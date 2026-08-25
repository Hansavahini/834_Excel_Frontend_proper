/**
 * Browser-side file helpers.
 *
 * What used to live here: parseEdi834ToRows(), generateFallbackRows() and
 * exportRowsToExcel() — a second, independent 834 interpreter written in
 * JavaScript that the conversion screen and the Archive screen both used to
 * build workbooks. It has been removed rather than repaired, for two reasons.
 *
 * It was wrong. It located a segment with loopSegs.find(), taking the first
 * match, which cannot work on the segments an 834 repeats: with three REF
 * segments in a loop it always returned the REF*0F value whether the column
 * wanted the SSN, the group number or the member id, and with DTP*348 and
 * DTP*349 present it returned the effective date for the termination column
 * too. generateFallbackRows() then made this worse by inventing two sample
 * members — WHITFIELD, MARCUS and RENATA, with a Springboro address — whenever
 * it had no content, so a download could produce a workbook of fictional people
 * under a real client's filename.
 *
 * And even a correct rewrite would be wrong to have. Two conversion engines
 * mean two answers to the same question, and no way to tell which one the user
 * is looking at. Django owns 834 interpretation now; the browser displays and
 * downloads what Django produced.
 */

/** Save raw text the caller already has in hand, e.g. a fetched 834 source. */
export function downloadTextFile(content, fileName = 'file.834') {
  const blob = new Blob([content], { type: 'text/plain;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = fileName;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}
