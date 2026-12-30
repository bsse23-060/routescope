from playwright.sync_api import sync_playwright, expect
import sys, pathlib, os
BASE=sys.argv[1] if len(sys.argv)>1 else 'http://127.0.0.1:4174'
with sync_playwright() as p:
    browser=p.chromium.launch(headless=True,executable_path=os.getenv("CHROMIUM_EXECUTABLE") or None,channel=os.getenv("PLAYWRIGHT_CHANNEL") or None,args=["--no-sandbox"] if os.getenv("CHROMIUM_EXECUTABLE") else [])
    page=browser.new_page(viewport={'width':1440,'height':1000},accept_downloads=True)
    errors=[]
    external=[]
    page.on("request",lambda req: external.append(req.url) if not req.url.startswith(BASE) and not req.url.startswith("blob:") and not req.url.startswith("data:") else None)
    page.on("pageerror",lambda exc:errors.append(str(exc)))
    page.on("console",lambda message:errors.append(message.text) if message.type=="error" else None)
    page.goto(BASE)
    page.locator('#route-text').wait_for()
    assert 'F' in page.locator('#route-text').inner_text()
    assert page.locator('#cost').inner_text()=='9'
    # The alternative must have the same physical cost, without changing the simulator.
    expect(page.locator('#alt-summary')).to_have_text('A → F: 2 shortest routes at cost 9.')
    original=page.locator('#route-text').inner_text()
    page.get_by_label('Route number').fill('2')
    page.get_by_label('Route number').press('Enter')
    expect(page.locator('#alt-result')).to_contain_text('A → C → E → F · Link costs: 5 + 2 + 2 = 9')
    page.locator('#start').click()
    expect(page.locator('#alt-result')).to_contain_text('Route 2 of 2')
    page.locator('#finish').click()
    expect(page.locator('#route-text')).to_have_text(original)
    with page.expect_download() as alt_file: page.locator('#export').click()
    import json
    exported=json.loads(pathlib.Path(alt_file.value.path()).read_text())
    assert exported['shortestRoutes']['inspected']=={'ordinal':2,'routers':['A','C','E','F'],'costs':[5,2,2]}
    page.get_by_label('Route number').fill('3')
    page.get_by_role('button',name='Inspect route').click()
    expect(page.locator('#alt-result')).to_contain_text('Enter a whole route number')
    page.locator('#preset').select_option('polska')
    expect(page.locator('#topology-summary')).to_have_text('12 routers / 18 active links')
    expect(page.locator('#alt-summary')).to_have_text('GDA → BYD: 2 shortest routes at cost 2.')
    expect(page.locator('#alt-result')).to_contain_text('GDA → KOL → BYD')
    page.get_by_label('Route number').fill('2')
    page.get_by_role('button',name='Inspect route').click()
    expect(page.locator('#alt-result')).to_contain_text('GDA → WAR → BYD')
    page.locator('#toggle-link').click()  # GDA–WAR down
    expect(page.locator('#alt-summary')).to_have_text('GDA → BYD: 1 shortest route at cost 2.')
    expect(page.locator('#alt-result')).to_contain_text('GDA → KOL → BYD')
    expect(page.get_by_role('button',name='Inspect route')).to_be_disabled()
    page.locator('#preset').select_option('metro')
    if '--capture' in sys.argv: page.screenshot(path='docs/workbench.png',full_page=True)
    page.locator('[data-link-index="1"]').focus()
    page.keyboard.press("Enter")
    assert page.locator('#link-select').input_value()=='1'
    assert page.evaluate("document.activeElement.getAttribute('data-link-index')")=='1'
    page.locator('#new-a').select_option('A')
    page.locator('#new-b').select_option('B')
    page.locator('#add-link').click()
    assert 'duplicate' in page.locator('#error').inner_text().lower()
    assert page.locator('#link-select').input_value()=='1'
    assert page.locator('#new-b').input_value()=='B'
    page.locator('#weight').fill('6')
    page.locator('#apply-weight').click()
    assert not page.locator('#error').inner_text()
    assert page.locator('#weight').input_value()=='6'
    page.locator('#reset').click()
    page.locator('#mode').select_option('dv')
    assert page.locator('#cost').inner_text()=='9'
    assert page.locator('#routing-table tr').last.locator('td').last.inner_text()=='VALID'
    page.locator('#loop-lab').click()
    assert page.locator('#route-state').inner_text()=='LOOP'
    assert page.locator('#routing-table tr').last.locator('td').last.inner_text()=='LOOP'
    expect(page.locator('#alt-result')).to_have_text('No active route.')
    if '--capture' in sys.argv: page.screenshot(path='docs/failure.png',full_page=True)
    page.locator('#finish').click()
    assert page.locator('#route-state').inner_text()=='UNREACHABLE'
    assert '12 rounds / 9 loop rounds / 24 vectors' in page.locator('#plain-result').inner_text()
    assert '3 rounds / 0 loop rounds / 6 vectors' in page.locator('#poison-result').inner_text()
    page.locator('#start').click()
    assert page.locator('#route-state').inner_text()=='STALE ROUTE'
    assert 'failed link' in page.locator('#event-text').inner_text()
    assert page.locator('#routing-table tr').last.locator('td').last.inner_text()=='STALE'
    page.locator('#source').select_option('B')
    assert page.locator('#round-label').inner_text()=='DV ROUND 0'
    assert page.locator('#route-state').inner_text()=='STALE ROUTE'
    page.locator('#source').select_option('A')
    page.locator('#poison').check()
    page.locator('#loop-lab').click()
    assert page.locator('#route-state').inner_text()!='LOOP'
    page.locator('#finish').click()
    assert page.locator('#route-state').inner_text()=='UNREACHABLE'
    assert page.locator('#dv-rounds').inner_text()=='3'
    if '--capture' in sys.argv: page.screenshot(path='docs/policy-comparison.png',full_page=True)
    page.locator('#toggle-link').click()
    page.locator('#finish').click()
    assert page.locator('#cost').inner_text()=='2'
    page.locator('#router-id').fill('Z')
    page.locator('#add-router').click()
    assert '4 routers' in page.locator('#topology-summary').inner_text()
    page.locator('#new-a').select_option('C');page.locator('#new-b').select_option('Z')
    page.locator('#add-link').click()
    page.locator('#dest').select_option('Z')
    page.locator('#finish').click()
    assert page.locator('#cost').inner_text()=='5'
    with page.expect_download() as d:page.locator('#export').click()
    assert d.value.suggested_filename=='routescope-experiment.json'
    saved=d.value.path()
    page.locator('#reset').click()
    page.locator('#import').set_input_files(saved)
    expect(page.locator("#import-status")).to_contain_text("Topology restored")
    assert page.locator('#cost').inner_text()=='5'
    assert page.locator('#dest').input_value()=='Z'
    page.locator('#import').set_input_files({'name':'invalid.json','mimeType':'application/json','buffer':b'{}'})
    expect(page.locator("#import-status")).to_contain_text("Import rejected")
    assert page.locator('#cost').inner_text()=='5'
    # Simulate asynchronous file reads: a preset switch must beat an older import.
    page.evaluate("() => { window.originalFileText=File.prototype.text; File.prototype.text=function(){return new Promise(resolve=>window.finishImport=()=>window.originalFileText.call(this).then(resolve));}; }")
    page.locator('#import').set_input_files(saved)
    expect(page.locator('#import-status')).to_contain_text('Reading experiment')
    page.locator('#preset').select_option('mesh')
    page.evaluate("async () => { await window.finishImport(); File.prototype.text=window.originalFileText; }")
    expect(page.locator('#topology-summary')).to_contain_text('6 routers')
    expect(page.locator('#dest')).to_have_value('F')
    expect(page.locator('#cost')).to_have_text('7')
    page.locator('#remove-router-select').select_option('F')
    page.locator('#remove-router').click()
    expect(page.locator('#topology-summary')).to_contain_text('5 routers')
    assert page.locator('#dest').input_value()!='F'
    assert page.locator('#link-select').locator('option').count()==7
    page.locator('#finish').click()
    assert page.locator('#route-state').inner_text()=='PATH FOUND'
    for router in ['B','C','D','E']:
        page.locator('#remove-router-select').select_option(router)
        page.locator('#remove-router').click()
    expect(page.locator('#topology-summary')).to_contain_text('1 routers')
    expect(page.locator('#remove-router')).to_be_disabled()
    expect(page.locator('#cost')).to_have_text('0')

    assert not errors, errors
    assert not external, external
    if BASE.startswith('http://127.0.0.1'):
        assert page.request.get(BASE+'/index.html').headers.get('x-content-type-options')=='nosniff'
        assert page.request.head(BASE+'/index.html').status==200
        assert page.request.post(BASE+'/index.html').status==405
        assert page.request.get(BASE+'/.git/config').status==404
    mobile=browser.new_page(viewport={'width':390,'height':844},is_mobile=True,device_scale_factor=1)
    mobile.goto(BASE)
    assert mobile.evaluate("document.documentElement.scrollWidth <= window.innerWidth")
    assert mobile.locator('#cost').inner_text()=='9'
    mobile.get_by_label('Route number').fill('2')
    mobile.get_by_role('button',name='Inspect route').click()
    expect(mobile.locator('#alt-result')).to_contain_text('Route 2 of 2')
    assert mobile.evaluate('document.documentElement.scrollWidth <= window.innerWidth')
    mobile.locator('#mode').select_option('dv')
    mobile.locator('#loop-lab').click()
    mobile.locator('#finish').click()
    assert mobile.locator('#route-state').inner_text()=='UNREACHABLE'
    assert mobile.evaluate('document.documentElement.scrollWidth <= window.innerWidth')
    mobile.locator('#reset').click()
    if '--capture' in sys.argv: mobile.screenshot(path='docs/mobile.png',full_page=True)
    browser.close()
print('PASS desktop/mobile simulation, failure loop, recovery, topology edits, export; no page errors')
