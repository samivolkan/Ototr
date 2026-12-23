// Store only reporting fields from a complete, verified Google response.
export async function captureReviewReporting(db: any, branch: any) {
  if (branch.branch_id !== 'branch-google-nilufer') return;
  if (branch.incremental || branch.pagination_complete !== true ||
      !Number.isSafeInteger(branch.totalReviewCount) ||
      branch.reviews.length !== branch.totalReviewCount || !branch.account_id || !branch.location_id) {
    throw new Error('Raporlama için tam Google yorum listesi doğrulanamadı.');
  }
  const stars: Record<string, number> = { ONE: 1, TWO: 2, THREE: 3, FOUR: 4, FIVE: 5 };
  const rows = branch.reviews.map((r: any) => ({ id: r.reviewId, date: r.createTime,
    rating: stars[r.starRating], replied: Boolean(String(r.reviewReply?.comment || '').trim()) }));
  const result = await db.rpc('capture_nilufer_review_reporting', { p_account: branch.account_id,
    p_location: branch.location_id, p_rows: rows, p_total: branch.totalReviewCount });
  if (result.error) throw new Error('Doğrulanmış yorum raporlama kaydı yazılamadı.');
}
