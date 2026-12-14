import React from 'react';
import { Badge, Note, Panel, Table } from './ui';

const time = value => value ? new Date(value).toLocaleString('tr-TR', { timeZone: 'Europe/Istanbul' }) : 'Henüz yok';

export function DailySeo({technical}) {
  const scan = technical?.payload;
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
  </>;
}
