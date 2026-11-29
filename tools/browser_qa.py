from playwright.sync_api import sync_playwright, expect
from pathlib import Path
import csv
import json
import socket
import subprocess,os,time,urllib.request
root=Path(__file__).resolve().parent.parent
oracle=os.environ.get('ECOCICLO_QA_MODE')=='oracle'
if oracle and os.environ.get('ORACLE_USER')!='PRY_ECOCICLO_QA':
 raise SystemExit('Usa el esquema aislado PRY_ECOCICLO_QA con el poblado inicial.')
with socket.socket() as listener:
 listener.bind(('127.0.0.1',0))
 port=listener.getsockname()[1]
command=['node','server/index.mjs']+([] if oracle else ['--demo'])
environment={**os.environ,'PORT':str(port)}
proc=subprocess.Popen(command,cwd=root,env=environment,stdout=subprocess.DEVNULL,stderr=subprocess.PIPE)
base=f'http://127.0.0.1:{port}'
evidence=root/'docs/evidencia'/('oracle' if oracle else '')
evidence.mkdir(parents=True,exist_ok=True)
try:
 for i in range(50):
  if proc.poll() is not None:
   raise RuntimeError(proc.stderr.read().decode('utf-8',errors='replace'))
  try:
   with urllib.request.urlopen(base+'/api/health',timeout=1) as response:
    health=json.load(response)
  except OSError:
   time.sleep(.1)
   continue
  assert health['data']['mode']==('oracle' if oracle else 'demo')
  break
 else: raise RuntimeError('No se pudo iniciar o conectar con el servidor de QA')
 with sync_playwright() as p:
  browser=p.chromium.launch(**({'executable_path':os.environ['CHROMIUM_PATH']} if os.environ.get('CHROMIUM_PATH') else {}));page=browser.new_page(viewport={'width':1440,'height':1000});errors=[]
  page.on('pageerror',lambda err:errors.append(str(err)))
  page.goto(base);expect(page.get_by_role('heading',name='Vista general')).to_be_visible();expect(page.locator('.kpi-value').nth(1)).to_contain_text('15.505');page.screenshot(path=evidence/'01_dashboard.png',full_page=True)
  page.get_by_role('button',name='kg',exact=True).click();expect(page.locator('button[data-action=contam-kg]')).to_have_attribute('aria-pressed','true')
  expect(page.locator('#connection')).to_have_text('Oracle conectado' if oracle else 'Demo · memoria')
  page.locator('a[href="#lote_recoleccion/5007"]').first.click();expect(page.get_by_role('heading',name='Lote 5007',exact=True)).to_be_visible();expect(page.get_by_text('2 registro(s) relacionados',exact=True)).to_be_visible();page.screenshot(path=evidence/'02_trazabilidad.png',full_page=True)
  page.locator('#nav a[href="#productor"]').click();page.locator('a[href="#productor/103"]').first.click();expect(page.get_by_role('heading',name='Cosmética Natural Ltda.')).to_be_visible();expect(page.get_by_text('99,5 %',exact=True).first).to_be_visible();page.screenshot(path=evidence/'03_productor.png',full_page=True)
  # All module list views and one detail per table.
  for k in ['comuna','materialidad','productor','planta_recicladora','transportista','punto_acopio','subproducto','declaracion_pom','lote_recoleccion','certificado_valorizacion','transformacion_lote']:
   page.locator(f'#nav a[href="#{k}"]').click();expect(page.locator('#list-table tbody tr').first).to_be_visible();page.get_by_role('link',name='Ver detalle →').first.click();expect(page.get_by_role('heading',name='Información del registro')).to_be_visible()
  page.locator('#nav a[href="#consultas"]').click();expect(page.locator('table').first.locator('tbody tr')).to_have_count(6);expect(page.locator('table').last.locator('tbody tr')).to_have_count(3)
  page.screenshot(path=evidence/'06_consultas.png',full_page=True)
  for action, column, expected in (
   ('query1','nro_lote',['5004','5002','5007','5008','5001','5005']),
   ('query2','capacidad_m3',['38.5','45','320']),
  ):
   with page.expect_download() as download:
    page.locator(f'button[data-action={action}]').click()
   with download.value.path().open(encoding='utf-8-sig',newline='') as file:
    assert [row[column] for row in csv.DictReader(file,delimiter=';')]==expected
  page.locator('#nav a[href="#calidad"]').click()
  expect(page.get_by_role('heading',name='Control de calidad')).to_be_visible()
  expect(page.get_by_role('link',name='5008',exact=True)).to_be_visible()
  page.locator('#nav a[href="#lote_recoleccion"]').click()
  page.locator('#status-filter').select_option('Rechazado')
  expect(page.locator('#list-table tbody tr')).to_have_count(1)
  expect(page.locator('#list-table tbody')).to_contain_text('5003')
  page.locator('#status-filter').select_option('')
  page.get_by_role('searchbox').fill('5007')
  expect(page.locator('#list-table tbody tr')).to_have_count(1)
  expect(page.locator('#list-table tbody')).to_contain_text('5007')
  page.get_by_role('searchbox').clear()
  page.locator('#nav a[href="#lote_recoleccion"]').click();page.get_by_role('button',name='+ Registrar lote').click();page.locator('[name=fk_id_punto]').select_option('10');page.locator('[name=fk_id_materialidad]').select_option('2');page.locator('[name=fk_id_transportista]').select_option('1');page.locator('[name=fecha_recoleccion]').fill('2026-03-29');page.locator('[name=peso_bruto_kg]').fill('1000');page.locator('[name=porc_contaminacion]').fill('2');page.get_by_role('button',name='Guardar registro').click();expect(page.get_by_role('heading',name='Lote 5009',exact=True)).to_be_visible();page.get_by_role('button',name='Clasificar lote').click();page.get_by_role('button',name='Guardar registro').click();expect(page.get_by_role('button',name='Emitir certificado')).to_be_visible();page.get_by_role('button',name='Emitir certificado').click();page.locator('[name=nro_certificado]').fill('CV-2026-007');page.locator('[name=fk_id_planta]').select_option('1');page.locator('[name=fk_id_productor]').select_option('103');page.locator('[name=kg_valorizados]').fill('950');page.locator('[name=kg_merma]').fill('49');page.locator('[name=subproduct]').select_option('1');page.locator('[name=obtained]').fill('950');page.get_by_role('button',name='Guardar registro').click();expect(page.locator('#form-error')).to_contain_text('deben igualar');page.locator('[name=kg_merma]').fill('50');page.get_by_role('button',name='Guardar registro').click();expect(page.get_by_role('heading',name='Certificados asociados')).to_be_visible();expect(page.get_by_role('link',name='CV-2026-007')).to_be_visible();page.locator('#nav a[href="#dashboard"]').click();expect(page.locator('.kpi-value').nth(1)).to_contain_text('16.455');page.get_by_role('button',name='Cambiar tema').click();expect(page.locator('html')).to_have_attribute('data-theme','dark');page.screenshot(path=evidence/'04_dashboard_oscuro.png',full_page=True);page.get_by_role('button',name='Cambiar tema').click()
  page.goto(base+'/#lote_recoleccion/5009')
  expect(page.get_by_role('link',name='CV-2026-007').first).to_be_visible()
  page.screenshot(path=evidence/'07_certificacion.png',full_page=True)
  if not oracle:
   page.locator('#nav a[href="#declaracion_pom"]').click()
   page.get_by_role('button',name='+ Nuevo registro').click()
   page.locator('[name=fk_id_productor]').select_option('103')
   page.locator('[name=fk_id_materialidad]').select_option('2')
   page.locator('[name=anio]').fill('2027')
   page.locator('[name=toneladas_declaradas]').fill('10')
   page.get_by_role('button',name='Guardar registro').click()
   page.get_by_role('button',name='Editar registro').click()
   page.locator('[name=toneladas_declaradas]').fill('11')
   page.get_by_role('button',name='Guardar registro').click()
   expect(page.get_by_text('Registro guardado correctamente.')).to_be_visible()
   page.locator('#nav a[href="#dashboard"]').click()
   page.locator('#year').select_option('2027')
   expect(page.locator('.kpi-value').nth(1)).to_have_text('0kg')
   expect(page.get_by_text('0 de 1.650 kg meta',exact=True)).to_be_visible()
   page.locator('#year').select_option('2026')
   expect(page.locator('.kpi-value').nth(1)).to_contain_text('16.455')
   for number in (901,902,903):
    result=page.request.post(base+'/api/catalogos/comuna',data={'id_comuna':number,'nombre_comuna':f'Comuna QA {number}'})
    assert result.status==201
   page.goto(base+'/#comuna')
   page.reload()
   expect(page.locator('#list-table tbody tr')).to_have_count(10)
   page.get_by_role('button',name='Siguiente').click()
   expect(page.locator('#list-table tbody tr')).to_have_count(1)
   expect(page.get_by_text('Página 2 de 2',exact=False)).to_be_visible()
   page.get_by_role('button',name='Anterior').click()
   expect(page.locator('#list-table tbody tr')).to_have_count(10)
   page.locator('#nav a[href="#dashboard"]').click()
  else:
   page.locator('#nav a[href="#dashboard"]').click()
  page.reload()
  page.keyboard.press('Tab')
  expect(page.get_by_role('link',name='Saltar al contenido')).to_be_focused()
  page.keyboard.press('Enter')
  expect(page.locator('#main')).to_be_focused()
  for width,height in [(1366,768),(1024,768),(390,844)]:
   page.set_viewport_size({'width':width,'height':height});expect(page.get_by_role('heading',name='Vista general')).to_be_visible();assert page.evaluate('document.documentElement.scrollWidth <= innerWidth+1'),f'Horizontal overflow at {width}'
  page.screenshot(path=evidence/'08_movil_ventana.png',animations='disabled')
  page.screenshot(path=evidence/'05_movil.png',full_page=True,animations='disabled');page.get_by_role('button',name='Abrir navegación').click();page.locator('#nav a[href="#lote_recoleccion"]').click();expect(page.get_by_role('heading',name='Lotes de recolección')).to_be_visible();assert page.evaluate('document.documentElement.scrollWidth <= innerWidth+1');assert not errors,errors
  browser.close()
 print('PASS: Dashboard inicial, 11 listados y detalles, filtro, búsqueda, control de calidad, ambas consultas y CSV, alta/clasificación/certificado, error y recuperación, métricas tras escritura, tema y responsive 1440/1366/1024/390. Sin excepciones JS.')
 if not oracle:
  print('PASS: Alta y edición de POM, cambio de período 2026–2027 y paginación. Enlace de salto operativo por teclado.')
finally:
 proc.terminate();proc.wait(timeout=8)
