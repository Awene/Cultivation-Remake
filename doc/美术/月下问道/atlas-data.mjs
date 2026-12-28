// 预览只读正式卷册，复用静态服务模式的校准逻辑。
import { readFileSync } from 'node:fs';
import { atlasIndexFiles, parseAtlasData } from '../../../extension/cultivation-remake/ui/opening/atlas.mjs';

export function atlasData() {
  const read = path => readFileSync(new URL('../../../map/' + path, import.meta.url), 'utf8');
  const files = atlasIndexFiles(read('凡界舆图.html'));
  return parseAtlasData(files.map(read));
}
