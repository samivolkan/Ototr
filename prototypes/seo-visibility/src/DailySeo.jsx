import React from 'react';
import { Badge, Note, Panel, Table } from './ui';

const time = value => value ? new Date(value).toLocaleString('tr-TR', { timeZone: 'Europe/Istanbul' }) : 'Henüz yok';

export function gscStatus(gsc) {
  if (gsc?.last_error === 'GSC_NOT_CONFIGURED') return 'Google yetkisi bekliyor';
  if (gsc?.last_error) return gsc.payload ? 'Son alım başarısız' : 'Bağlantı hatası';
  return gsc?.payload ? 'Bağlı' : 'İlk alım bekleniyor';
}

export function DailySeo({ gsc, technical }) {
  const report = gsc?.payload;
  const scan = technical?.payload;
  const queryColumns = [
    { key: 'key', label: 'Sorgu' }, { key: 'clicks', label: 'Tıklama' },
    { key: 'impressions', label: 'Gösterim' }, { key: 'rate', label: 'TO' },
    { key: 'rank', label: 'Ort. konum' },
  ];
  const dayColumns = [{ key: 'key', label: 'Tarih' }, ...queryColumns.slice(1)];
  const display = rows => rows.map(row => ({
    ...row, rate: (row.ctr * 100).toLocaleString('tr-TR', { maximumFractionDigits: 1 }) + '%',
    rank: row.position.toLocaleString('tr-TR', { maximumFractionDigits: 1 }),
  }));
  return <>
    <Panel title="Günlük teknik takip" subtitle="Her gün 06.30 TSİ · Nilüfer kurumsal sayfası ve destek sayfaları">
      <p>Son tarama {time(technical?.last_success_at)}</p>
      {technical?.last_error && <Note tone="amber">Son teknik kontrol tamamlanamadı. Kod {technical.last_error}</Note>}
      {scan && <>
        <p>Sitemap: {scan.sitemap.includesBranch ? 'Nilüfer sayfası listede' : 'Nilüfer sayfası doğrulanamadı'}</p>
        <Table columns={[{ key: 'url', label: 'Sayfa' }, { key: 'status', label: 'HTTP' }, { key: 'finding', label: 'Bulgu' }]}
          rows={scan.checks.map(row => ({ ...row, status: row.status ?? 'Alınamadı', finding: row.flags.join(', ') || 'Yok' }))}/>
      </>}
    </Panel>
    <Panel title="Search Console · Nilüfer" subtitle="Kurumsal şube URL’si · Organik web araması">
      <Badge tone={report && !gsc.last_error ? 'green' : 'amber'}>{gscStatus(gsc)}</Badge>
      <p>Son başarılı alım {time(gsc?.last_success_at)}</p>
      {gsc?.last_error && <Note tone="amber">Kod {gsc.last_error}. Varsa önceki başarılı rapor gösterilir.</Note>}
      {report && <>
        <p>{report.start} – {report.end} · Kesinleşmiş Google verisi</p>
        <p>Google indeks durumu: {report.inspection.coverage || 'Alınamadı'} · Google canonical: {report.inspection.canonical || 'Alınamadı'}</p>
        {report.days.length > 0
          ? <Table defaultSort="key" columns={dayColumns} rows={display(report.days)}/>
          : <Note>Bu URL ve dönem için Google günlük satır döndürmedi.</Note>}
        {report.queries.length > 0 && <>
          <h3>İlk 25 sorgu</h3>
          <Table defaultSort="clicks" columns={queryColumns} rows={display(report.queries)}/>
        </>}
      </>}
    </Panel>
  </>;
}
