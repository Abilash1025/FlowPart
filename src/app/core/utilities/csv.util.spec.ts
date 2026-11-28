import { buildCsv, CSV_BOM } from './csv.util';

describe('CSV export builder', () => {
  it('starts with a UTF-8 BOM so Excel reads accents and symbols correctly', () => {
    expect(buildCsv(['A'], [['é']]).startsWith(CSV_BOM)).toBeTrue();
  });

  it('writes a header row followed by data rows separated by CRLF', () => {
    const csv = buildCsv(['Name', 'Days'], [['Design', 5], ['Build', 12]]).slice(1);
    expect(csv.split('\r\n')).toEqual(['Name,Days', 'Design,5', 'Build,12']);
  });

  it('quotes cells containing commas, quotes or line breaks (RFC 4180)', () => {
    const csv = buildCsv(['Note'], [['Hello, world'], ['She said "hi"'], ['Line1\nLine2']]).slice(1);
    expect(csv).toContain('"Hello, world"');
    expect(csv).toContain('"She said ""hi"""');
    expect(csv).toContain('"Line1\nLine2"');
  });

  it('treats null and undefined as empty cells', () => {
    expect(buildCsv(['A', 'B'], [[null, undefined]]).slice(1)).toBe('A,B\r\n,');
  });

  it('defuses spreadsheet formulas but keeps negative numbers intact', () => {
    const csv = buildCsv(['V'], [['=SUM(A1:A9)'], ['@cmd'], ['+1+1'], [-5], ['-5'], ['-abc']]).slice(1).split('\r\n');
    expect(csv[1]).toBe("'=SUM(A1:A9)");
    expect(csv[2]).toBe("'@cmd");
    expect(csv[3]).toBe("'+1+1");
    expect(csv[4]).toBe('-5');
    expect(csv[5]).toBe('-5');
    expect(csv[6]).toBe("'-abc");
  });

  it('produces only a header row when there is no data', () => {
    expect(buildCsv(['Only'], []).slice(1)).toBe('Only');
  });
});
