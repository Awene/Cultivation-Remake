"""离线提取凡界世界书。仅在更新资料时需要 Python 与 PyYAML。"""
import json
import re
import sys
from pathlib import Path

import yaml

HERE = Path(__file__).resolve().parent
ROOT = HERE.parent
LORE = ROOT.parent / "lore" / "fanjie"
graph = json.loads((ROOT / "编图/凡界图谱.json").read_text(encoding="utf-8-sig"))
domains, entries, outlines = [], {}, {}
folders = {d["code"]: f"{d['code']}_{d['name']}/风物" for d in graph["domains"]}
folders["00"] = "合卷/跨州线路"
pictures = {p.stem for folder in folders.values() for p in (ROOT / folder).glob("loc_fj_*.webp")}


def introduction(row):
    # YAML 折叠段落在汉字之间产生空格，排版时只合并中文行，保留西文词间空格。
    text = (row.get("public") or {}).get("overview") or row.get("brief")
    if not isinstance(text, str) or not text.strip():
        raise ValueError(f"{row['id']} 缺少介绍")
    return re.sub(r"(?<=[^\x00-\x7f]) +(?=[^\x00-\x7f])", "", text.strip())


for d in graph["domains"]:
    book = yaml.load((LORE / f"{d['code']}_{d['name']}.yaml").read_text(encoding="utf-8-sig"),
                     Loader=getattr(yaml, "CSafeLoader", yaml.SafeLoader))
    assert (book["domain"]["id"], book["domain"]["name"]) == (d["id"], d["name"])
    domains.append({k: d[k] for k in ("code", "name", "box", "legacyIds")})
    for key, dest in [("nodes", entries), ("areas", outlines)]:
        for row in book.get(key) or []:
            assert row["id"] not in dest and row["id"].split("_")[2] == d["code"], row["id"]
            dest[row["id"]] = row

nodes = {}
point_ids = {n["id"] for n in graph["nodes"]}
missing = point_ids - set(entries)
if missing:
    raise ValueError(f"世界书缺少地点 {sorted(missing)}")
assert not (set(entries) - point_ids), sorted(set(entries) - point_ids)
for a in graph["areas"]:
    assert outlines[a["id"]]["name"] == a["name"], a["id"]
assert set(outlines) == {n["id"] for n in graph["areas"]}
assert not (pictures - point_ids), pictures - point_ids
for n in graph["nodes"]:
    i, legacy = n["id"], n["legacyId"]
    assert legacy not in nodes, i
    assert n["name"] == entries[i]["name"], i
    if "--strict" in sys.argv:
        for field in ("tier", "hidden"):
            assert n[field] == entries[i][field], (i, field)
    nodes[legacy] = dict(id=i, name=n["name"], text=introduction(entries[i]))
    if n.get("alias"):
        nodes[legacy]["alias"] = n["alias"]
    art = f"{folders[i.split('_')[2]]}/{i}.webp"
    assert (ROOT / art).is_file(), f"缺少州内配图 {art}"
    nodes[legacy]["art"] = art
    # 图谱中有坐标，但正式卷未绘入的两个小标点。接在原有索引末尾，保留所有旧行程。
    if legacy in ("strait-reed", "canghai-eastdock12"):
        assert i in pictures
        nodes[legacy].update(coord=n["coord"], type=n["type"], zone=n["zone"])

# 线路没有独立的地点世界书。沿用正式行路记录，跨州路线按沿线节点归入各州。
routes, route_art = {}, {}
for r in graph["routes"]:
    codes = {r["domainId"][-2:]} - {"00"}
    if not codes:
        codes = {i.split("_")[2] for i in r["via"] if i in point_ids}
    routes[r["legacyId"]] = sorted(codes)
    # 交通图另有五条逻辑通路，在正式图中没有单独的展卷。
    art = f"{folders[r['domainId'][-2:]]}/{r['id']}.webp"
    if (ROOT / art).is_file():
        route_art[r["legacyId"]] = art

data = dict(domains=domains, nodes=nodes, routes=routes, routeArt=route_art)
output = "window.FANJIE_LORE = " + json.dumps(data, ensure_ascii=False, separators=(",", ":")) + ";\n"
if "--check" in sys.argv:
    assert (HERE / "介绍.js").read_text(encoding="utf-8") == output, "地志内容已变，请重新执行 地志/编录.py"
else:
    (HERE / "介绍.js").write_text(output, encoding="utf-8")
full = sum(bool((r.get("public") or {}).get("overview")) for r in entries.values())
print(f"{len(domains)} 州，{len(nodes)} 个地点，公开概述 {full}，短介绍 {len(entries)-full}，地点图 {len(pictures)}，线路图 {len(route_art)}")

