from zipfile import ZipFile
from xml.etree import ElementTree as ET
import csv
ns={'s':'http://schemas.openxmlformats.org/spreadsheetml/2006/main'}
with ZipFile('analytics-test.xlsx') as z:
    assert z.testzip() is None
    for name in z.namelist():
        ET.fromstring(z.read(name))
    workbook=ET.fromstring(z.read('xl/workbook.xml'))
    assert [s.attrib['name'] for s in workbook.findall('.//s:sheet',ns)]==['Antrenamente','Serii','Măsurători','Grupe musculare']
    sets=ET.fromstring(z.read('xl/worksheets/sheet2.xml'))
    assert len(sets.findall('.//s:row',ns))==5
    volume=sum(float(c.find('s:v',ns).text) for c in sets.findall('.//s:c',ns) if c.attrib['r'].startswith('K') and c.find('s:v',ns) is not None)
    assert volume==2160
    body=ET.fromstring(z.read('xl/worksheets/sheet3.xml'))
    assert body.find(".//s:c[@r='B2']/s:v",ns).text=='82.1'
    assert body.find(".//s:c[@r='H2']/s:is/s:t",ns).text=='Dimineața'
    muscle=ET.fromstring(z.read('xl/worksheets/sheet4.xml'))
    assert len(muscle.findall('.//s:row',ns))==20
    # The fixture contains 4 confirmed Leg Press sets, 2160 kg×rep; no archived rows.
    muscle_volume=sum(float(c.find('s:v',ns).text) for c in muscle.findall('.//s:c',ns) if c.attrib['r'].startswith('E') and c.find('s:v',ns) is not None)
    assert abs(muscle_volume-2160)<0.02
    labels=[c.find('s:is/s:t',ns).text for c in muscle.findall('.//s:c',ns) if c.attrib['r'].startswith('A') and c.find('s:is/s:t',ns) is not None]
    assert 'Cvadricepși' in labels and 'Gambe' in labels
with open('analytics-test.csv',encoding='utf-8-sig',newline='') as f:
    rows=list(csv.reader(f,delimiter=';'))
    assert rows[1][1]=='82,1'
    assert rows[1][-1]=='Dimineața'
print('XLSX package, numeric cells, totals, and CSV verified.')
