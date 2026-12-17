param(
    [ValidateRange(1024, 65535)][int]$Port = 3010,
    [switch]$NoBrowser
)

Set-StrictMode -Version Latest
$ErrorActionPreference = 'Stop'
[Console]::OutputEncoding = New-Object System.Text.UTF8Encoding($false)
$rootPath = [IO.Path]::GetFullPath((Join-Path $PSScriptRoot 'site'))
$rootPrefix = $rootPath + [IO.Path]::DirectorySeparatorChar
if (-not [IO.Directory]::Exists($rootPath)) {
    throw 'Paketin tamamını ZIP içinden çıkarın; site klasörü bulunamadı.'
}

$contentTypes = @{
    '.html' = 'text/html; charset=utf-8'
    '.js' = 'text/javascript; charset=utf-8'
    '.mjs' = 'text/javascript; charset=utf-8'
    '.css' = 'text/css; charset=utf-8'
    '.json' = 'application/json; charset=utf-8'
    '.webmanifest' = 'application/manifest+json'
    '.svg' = 'image/svg+xml'
    '.png' = 'image/png'
    '.jpg' = 'image/jpeg'
    '.jpeg' = 'image/jpeg'
    '.webp' = 'image/webp'
    '.ico' = 'image/x-icon'
    '.woff2' = 'font/woff2'
}

function Send-StaticResponse {
    param($Stream, [int]$Code, [string]$ContentType, [byte[]]$Body, [bool]$HeadOnly)
    $statusText = @{200='OK';400='Bad Request';403='Forbidden';404='Not Found';405='Method Not Allowed'}[$Code]
    $crlf = ([string][char]13) + ([string][char]10)
    $headers = @(
        "HTTP/1.1 $Code $statusText",
        "Content-Type: $ContentType",
        "Content-Length: $($Body.Length)",
        'Connection: close',
        'Cache-Control: no-store',
        'Allow: GET, HEAD',
        'X-Content-Type-Options: nosniff',
        'Referrer-Policy: no-referrer',
        "Content-Security-Policy: default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; font-src 'self' data:; connect-src 'none'; object-src 'none'; base-uri 'self'; form-action 'self'"
    )
    $headerBytes = [Text.Encoding]::ASCII.GetBytes(($headers -join $crlf) + $crlf + $crlf)
    $Stream.Write($headerBytes, 0, $headerBytes.Length)
    if (-not $HeadOnly -and $Body.Length -gt 0) { $Stream.Write($Body, 0, $Body.Length) }
    $Stream.Flush()
}

$listener = New-Object Net.Sockets.TcpListener([Net.IPAddress]::Loopback, $Port)
try {
    $listener.Start(32)
} catch {
    throw "Yerel $Port portu açılamadı. Başka bir port için: .\Baslat.ps1 -Port 3011"
}
$demoUrl = "http://127.0.0.1:$Port/Ototr/isler/app/?demo=task#home"
Write-Host ''
Write-Host 'OTOTR Görev Takip - Yerel demo' -ForegroundColor Cyan
Write-Host $demoUrl -ForegroundColor Green
Write-Host 'Bu pencere açık kaldığı sürece demo çalışır. Durdurmak için Ctrl+C.'
Write-Host 'ChatGPT oturumu ve bulut ortamına bağlantı gerekmez. Canlı ERP bağlantısı yoktur.'
if (-not $NoBrowser) { Start-Process $demoUrl }

try {
    while ($true) {
        $connection = $listener.AcceptTcpClient()
        try {
            $connection.ReceiveTimeout = 5000
            $connection.SendTimeout = 5000
            $stream = $connection.GetStream()
            $header = New-Object 'System.Collections.Generic.List[byte]'
            $complete = $false
            while ($header.Count -lt 16384) {
                $nextByte = $stream.ReadByte()
                if ($nextByte -lt 0) { break }
                $header.Add([byte]$nextByte)
                $n = $header.Count
                if ($n -ge 4 -and $header[$n-4] -eq 13 -and $header[$n-3] -eq 10 -and $header[$n-2] -eq 13 -and $header[$n-1] -eq 10) {
                    $complete = $true
                    break
                }
            }
            if (-not $complete) { continue }
            $headerText = [Text.Encoding]::ASCII.GetString($header.ToArray())
            $requestLine = ($headerText -split [char]10)[0].Trim()
            $parts = $requestLine.Split(' ')
            $code = 400
            $type = 'text/plain; charset=utf-8'
            $body = [Text.Encoding]::UTF8.GetBytes('Geçersiz istek.')
            $headOnly = $false
            $hostLines = @($headerText -split [char]10 | Where-Object { $_ -match '^Host:' })
            $validHost = $hostLines.Count -eq 1 -and $hostLines[0].Trim() -match '^Host:\s*(127\.0\.0\.1|localhost):([0-9]+)$'
            if ($validHost) { $validHost = [int]$Matches[2] -eq $Port }
            if ($parts.Length -eq 3) {
                $headOnly = $parts[0] -eq 'HEAD'
                if (-not $validHost) {
                    $code = 403
                    $body = [Text.Encoding]::UTF8.GetBytes('Yalnız yerel adres kullanılabilir.')
                } elseif ($parts[0] -notin @('GET', 'HEAD')) {
                    $code = 405
                    $body = [Text.Encoding]::UTF8.GetBytes('Bu demo yalnız dosya okuma isteği kabul eder.')
                } elseif ($parts[1].StartsWith('/')) {
                    $relativePath = [Uri]::UnescapeDataString(($parts[1] -split '\?', 2)[0]).Replace('\', '/').TrimStart('/')
                    if (-not $relativePath) { $relativePath = 'index.html' }
                    if ($relativePath.EndsWith('/')) { $relativePath += 'index.html' }
                    $filePath = [IO.Path]::GetFullPath((Join-Path $rootPath $relativePath))
                    $unsafeSegments = @($relativePath.Split('/') | Where-Object { $_ -eq '.' -or $_ -eq '..' -or $_.EndsWith('.') -or $_.EndsWith(' ') })
                    if ($unsafeSegments.Count -gt 0 -or $relativePath.Contains(':') -or -not $filePath.StartsWith($rootPrefix, [StringComparison]::OrdinalIgnoreCase)) {
                        $code = 403
                        $body = [Text.Encoding]::UTF8.GetBytes('Bu dosyaya erişim yok.')
                    } elseif ([IO.File]::Exists($filePath)) {
                        $extension = [IO.Path]::GetExtension($filePath).ToLowerInvariant()
                        if ($contentTypes.ContainsKey($extension)) {
                            $code = 200
                            $type = $contentTypes[$extension]
                            $body = [IO.File]::ReadAllBytes($filePath)
                        } else {
                            $code = 404
                            $body = [Text.Encoding]::UTF8.GetBytes('Dosya bulunamadı.')
                        }
                    } else {
                        $code = 404
                        $body = [Text.Encoding]::UTF8.GetBytes('Dosya bulunamadı.')
                    }
                }
            }
            Send-StaticResponse $stream $code $type $body $headOnly
        } catch {
            # A disconnected browser must not stop the local static server.
        } finally {
            $connection.Dispose()
        }
    }
} finally {
    $listener.Stop()
}
