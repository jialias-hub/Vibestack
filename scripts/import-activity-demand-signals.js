const fs = require("node:fs");
const path = require("node:path");
const zip = require("node:zlib");
const { execFileSync } = require("node:child_process");

function ensureDir(dirPath) {
  fs.mkdirSync(dirPath, { recursive: true });
}

function runPythonExtractor(inputPath) {
  const script = `
import json, zipfile, xml.etree.ElementTree as ET, sys
from collections import defaultdict

path = sys.argv[1]
NS='{http://schemas.openxmlformats.org/spreadsheetml/2006/main}'

def parse_sheets(file_path):
    with zipfile.ZipFile(file_path) as z:
        shared = []
        if 'xl/sharedStrings.xml' in z.namelist():
            root = ET.fromstring(z.read('xl/sharedStrings.xml'))
            for si in root.findall(f'{NS}si'):
                shared.append(''.join(t.text or '' for t in si.iter(f'{NS}t')))
        wb = ET.fromstring(z.read('xl/workbook.xml'))
        rels = ET.fromstring(z.read('xl/_rels/workbook.xml.rels'))
        rel_map = {r.attrib['Id']: r.attrib['Target'] for r in rels}
        sheets = []
        for s in wb.find(f'{NS}sheets'):
            rid = s.attrib['{http://schemas.openxmlformats.org/officeDocument/2006/relationships}id']
            sheets.append((s.attrib['name'], 'xl/' + rel_map[rid]))

        result = {}
        for name, target in sheets:
            root = ET.fromstring(z.read(target))
            rows = []
            for row in root.findall(f'.//{NS}sheetData/{NS}row'):
                vals = []
                for c in row.findall(f'{NS}c'):
                    t = c.attrib.get('t')
                    v = c.find(f'{NS}v')
                    if v is None:
                        vals.append('')
                        continue
                    raw = v.text or ''
                    if t == 's':
                        vals.append(shared[int(raw)] if raw.isdigit() else raw)
                    else:
                        vals.append(raw)
                rows.append(vals)
            result[name] = rows
        return result

def summarize(rows):
    province_totals = defaultdict(int)
    city_totals = []
    for row in rows[2:]:
        if len(row) < 3:
            continue
        province = (row[0] or '').strip()
        city = (row[1] or '').strip()
        value = (row[2] or '').strip()
        if not province or not city or not value:
            continue
        try:
            count = int(float(value))
        except Exception:
            continue
        province_totals[province] += count
        city_totals.append({
            'provinceName': province,
            'cityName': city,
            'completedStudents': count
        })
    city_totals.sort(key=lambda item: item['completedStudents'], reverse=True)
    province_items = [
        {'provinceName': province, 'completedStudents': count}
        for province, count in sorted(province_totals.items(), key=lambda item: item[1], reverse=True)
    ]
    return province_items, city_totals

sheets = parse_sheets(path)
events = []
province_index = defaultdict(lambda: {'provinceName': '', 'events': {}, 'combinedCompletedStudents': 0})
city_index = defaultdict(lambda: {'provinceName': '', 'cityName': '', 'events': {}, 'combinedCompletedStudents': 0})

for event_name, rows in sheets.items():
    province_items, city_items = summarize(rows)
    event_key = event_name.replace('年', '_').replace('专题', '').replace(' ', '_')
    events.append({
        'eventName': event_name,
        'eventKey': event_key,
        'provinceTotals': province_items,
        'cityTotals': city_items
    })

    for item in province_items:
        key = item['provinceName']
        province_index[key]['provinceName'] = item['provinceName']
        province_index[key]['events'][event_key] = item['completedStudents']
        province_index[key]['combinedCompletedStudents'] += item['completedStudents']

    for item in city_items:
        key = item['provinceName'] + '::' + item['cityName']
        city_index[key]['provinceName'] = item['provinceName']
        city_index[key]['cityName'] = item['cityName']
        city_index[key]['events'][event_key] = item['completedStudents']
        city_index[key]['combinedCompletedStudents'] += item['completedStudents']

province_rank = sorted(province_index.values(), key=lambda item: item['combinedCompletedStudents'], reverse=True)
city_rank = sorted(city_index.values(), key=lambda item: item['combinedCompletedStudents'], reverse=True)

output = {
    'schemaVersion': 'school_safety_activity_demand_signals_v1',
    'sourceFileName': path.split('/')[-1],
    'eventCount': len(events),
    'events': events,
    'combinedProvinceRank': province_rank,
    'combinedCityRank': city_rank,
    'topSummary': {
        'provinces': province_rank[:10],
        'cities': city_rank[:20]
    }
}

print(json.dumps(output, ensure_ascii=False, indent=2))
`;

  return execFileSync("python3", ["-c", script, inputPath], { encoding: "utf8" });
}

function main() {
  const inputPath =
    process.argv[2] ||
    process.env.SCHOOL_SAFETY_ACTIVITY_DEMAND_XLSX;
  if (!inputPath) {
    throw new Error(
      "请通过命令参数或 SCHOOL_SAFETY_ACTIVITY_DEMAND_XLSX 指定活动需求表格路径，避免脚本依赖个人桌面路径。"
    );
  }
  const projectRoot = path.resolve(__dirname, "..");
  const outputDir = path.join(projectRoot, "modules/dkb");
  const outputPath = path.join(outputDir, "activity-demand-signals-v1.json");
  const raw = runPythonExtractor(inputPath);

  ensureDir(outputDir);
  fs.writeFileSync(outputPath, raw.endsWith("\n") ? raw : `${raw}\n`, "utf8");

  const parsed = JSON.parse(raw);
  console.log(
    JSON.stringify(
      {
        schemaVersion: parsed.schemaVersion,
        sourceFileName: parsed.sourceFileName,
        eventCount: parsed.eventCount,
        topProvince: parsed.topSummary.provinces[0] || null,
        topCity: parsed.topSummary.cities[0] || null,
        outputPath
      },
      null,
      2
    )
  );
}

main();
