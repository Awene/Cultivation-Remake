// 预览只读正式卷册，复用静态服务模式的校准逻辑。
import { readFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { atlasIndexFiles, parseAtlasData, atlasHitRows } from '../../../extension/cultivation-remake/ui/opening/atlas.mjs';

export function atlasData() {
  const read = path => readFileSync(new URL('../../../map/' + path, import.meta.url), 'utf8');
  const files = atlasIndexFiles(read('凡界舆图.html'));
  const atlas = parseAtlasData(files.map(read));
  const grid = gunzipSync(readFileSync(new URL('../../../map/州界/分域.gz', import.meta.url)));
  atlas.rows = atlasHitRows(grid, atlas.bounds);
  return atlas;
}
