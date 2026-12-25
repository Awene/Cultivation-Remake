import { buildPreview } from '../../preview/build.mjs';
buildPreview(import.meta.url, '人物穿搭', ['style.css'], '预览');
buildPreview(new URL('../profile/',import.meta.url), '人物');
