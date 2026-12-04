"""Browser acceptance checks for the supplied PolicyTrellis build.

Run from the project folder after `npm run build`.
Requires Python Playwright and Chromium. CHROMIUM_PATH can select an installed browser.
"""
import json
import os
from pathlib import Path
import re
import socket
import subprocess
import tempfile
import time
import unittest
from urllib.error import URLError
from urllib.request import urlopen
from uuid import uuid4

from playwright.sync_api import expect, sync_playwright


VOICE_FIXTURE = """
window.qaSpeech = { said: [], cancelled: 0 };
navigator.mediaDevices.getUserMedia = async () => {
  const context = new AudioContext();
  const oscillator = context.createOscillator();
  const destination = context.createMediaStreamDestination();
  oscillator.connect(destination);
  oscillator.start();
  window.qaVoiceTrack = destination.stream.getAudioTracks()[0];
  const stop = window.qaVoiceTrack.stop.bind(window.qaVoiceTrack);
  window.qaVoiceTrack.stop = () => { stop(); context.close().catch(() => {}); };
  return destination.stream;
};
Object.defineProperty(window, 'speechSynthesis', { value: {
  speak(utterance) { window.qaSpeech.said.push(utterance.text); },
  cancel() { window.qaSpeech.cancelled++; }
} });
window.SpeechRecognition = class {
  constructor() { window.qaRecognition = this; }
  start() { queueMicrotask(() => this.onstart?.()); }
  stop() { queueMicrotask(() => this.onend?.()); }
  abort() { this.stop(); }
  words(text, final) {
    this.onresult?.({resultIndex: 0, results: [{0: {transcript: text}, isFinal: final}]});
  }
};
"""


class BrowserQA(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        project = Path.cwd()
        if not (project / 'dist/server/index.js').is_file():
            raise RuntimeError('Run npm run build in the PolicyTrellis folder first.')
        scratch = tempfile.TemporaryDirectory(prefix='policytrellis-qa-')
        cls.addClassCleanup(scratch.cleanup)
        with socket.socket() as reservation:
            reservation.bind(('127.0.0.1', 0))
            port = reservation.getsockname()[1]
        cls.base = f'http://127.0.0.1:{port}'
        env = os.environ.copy()
        for name in ('OPENAI_API_KEY', 'QDRANT_URL', 'QDRANT_API_KEY',
                     'SUPABASE_URL', 'SUPABASE_SERVER_KEY'):
            env.pop(name, None)
        env['EVERSURE_DB_PATH'] = str(Path(scratch.name) / 'qa.sqlite')
        log = (Path(scratch.name) / 'server.log').open('w+')
        cls.addClassCleanup(log.close)
        server = subprocess.Popen(
            ['node', 'server/node.mjs', '--host', '127.0.0.1', '--port', str(port)],
            env=env, stdout=log, stderr=subprocess.STDOUT,
        )
        cls.addClassCleanup(cls.stop_server, server)
        for _ in range(60):
            try:
                with urlopen(cls.base + '/api/health', timeout=1) as response:
                    if response.status == 200:
                        break
            except URLError:
                if server.poll() is not None:
                    break
                time.sleep(0.15)
        else:
            raise RuntimeError('Local app did not answer its health check.')
        if server.poll() is not None:
            log.seek(0)
            raise RuntimeError(log.read())
        playwright = sync_playwright().start()
        cls.addClassCleanup(playwright.stop)
        cls.browser = playwright.chromium.launch(
            executable_path=os.environ.get('CHROMIUM_PATH'),
            args=['--autoplay-policy=no-user-gesture-required'],
        )
        cls.addClassCleanup(cls.browser.close)

    @staticmethod
    def stop_server(server):
        if server.poll() is None:
            server.terminate()
            try:
                server.wait(timeout=5)
            except subprocess.TimeoutExpired:
                server.kill()
                server.wait()

    def setUp(self):
        self.context = self.browser.new_context(
            viewport={'width': 1440, 'height': 1000}, permissions=['microphone'],
        )
        self.addCleanup(self.context.close)
        self.page = self.context.new_page()
        self.errors = []
        self.page.on('pageerror', lambda error: self.errors.append(str(error)))
        self.page.set_default_timeout(12000)

    def tearDown(self):
        self.assertEqual(self.errors, [], 'Uncaught browser errors')

    @staticmethod
    def send(view, question):
        view.get_by_role('textbox', name='Message', exact=True).fill(question)
        view.get_by_role('button', name='Send message').click()

    @staticmethod
    def wait_for_reply(view):
        expect(view.get_by_role('button', name='Stop response')).to_have_count(0, timeout=12000)
        return view.locator('.message.agent').last

    def test_case_stream_and_observability(self):
        self.page.goto(self.base + '/support')
        self.send(self.page, 'Open a support case for an account login issue.')
        expect(self.page.locator('.steps li.running').first).to_be_visible()
        expect(self.page.locator('.steps li.done')).to_have_count(5, timeout=12000)
        answer = self.wait_for_reply(self.page)
        expect(answer.locator('.message-text')).to_contain_text('Simulated priority support case')
        expect(self.page.locator('.metrics')).to_contain_text(re.compile(r'\d+ ms'))
        expect(self.page.locator('.metrics')).to_contain_text('Policy or workflow only')
        expect(self.page.locator('.metrics')).to_contain_text('No generation charge')
        expect(self.page.locator('.evidence')).to_contain_text('SQLite')
        toggle = self.page.locator('.trace-toggle')
        toggle.click()
        expect(self.page.get_by_role('complementary', name='Observability')).to_have_count(0)
        toggle.click()
        expect(self.page.locator('.steps li.done')).to_have_count(5)

    def test_billing_prompt_trace_and_provider_fallbacks(self):
        self.page.goto(self.base + '/support')
        question = 'Where can I download my billing invoices?'
        self.send(self.page, question)
        reply = self.wait_for_reply(self.page)
        expect(reply.locator('.message-text')).to_contain_text('issuing insurer’s secure billing portal')
        expect(reply.get_by_role('link', name='Open Billing & payments')).to_have_attribute('href', '/#billing')
        expect(self.page.locator('.metrics')).to_contain_text('Model key required')
        self.page.get_by_text('View system prompt', exact=True).click()
        expect(self.page.locator('.evidence')).to_contain_text('Policy template:')
        for scenario, pattern in [('timeout', 'timeout'), ('rate', 'rate limit'), ('tool', 'tier service')]:
            with self.subTest(scenario=scenario):
                self.page.get_by_role('combobox', name='Failure simulation').select_option(scenario)
                self.send(self.page, question)
                reply = self.wait_for_reply(self.page)
                expected = 'Contact support' if scenario == 'tool' else 'Policy fallback'
                expect(reply.locator('.outcome')).to_have_text(expected)
                expect(self.page.locator('.observability')).to_contain_text(re.compile(pattern, re.I))
                step = self.page.locator('.steps li.failed' if scenario == 'tool' else '.steps li.fallback')
                expect(step).to_contain_text('Step failed' if scenario == 'tool' else 'Policy fallback used')
                expect(self.page.locator('.steps .lucide-x')).to_have_count(0)

    def test_quota_fallback_keeps_diagnostics_without_failed_icon(self):
        events = [
            ('step', {'id': 'compose', 'name': 'Compose grounded reply', 'status': 'failed',
                      'ms': 224, 'detail': 'OpenAI API quota exhausted'}),
            ('evidence', {'outcome': 'Policy fallback', 'provider': 'Policy fallback',
                          'fallback': 'OpenAI API quota exhausted'}),
            ('delta', {'text': 'Open Billing & payments.'}),
            ('metrics', {'first': 360, 'total': 3239, 'input': None, 'output': None,
                         'cost': None, 'modelStatus': 'quota'}),
        ]
        stream = ''.join(f'event: {event}\ndata: {json.dumps(data)}\n\n' for event, data in events)
        self.page.route('**/api/chat', lambda route: route.fulfill(
            status=200, content_type='text/event-stream', body=stream,
        ))
        self.page.goto(self.base + '/support')
        self.send(self.page, 'Where can I download my billing invoices?')
        expect(self.wait_for_reply(self.page)).to_contain_text('Open Billing')
        step = self.page.locator('.steps li.fallback')
        expect(step).to_contain_text('Policy fallback used')
        expect(step).to_contain_text('OpenAI API quota exhausted')
        expect(step).to_contain_text('224 ms')
        expect(self.page.locator('.steps .lucide-x')).to_have_count(0)
        expect(self.page.locator('.metrics')).to_contain_text('Usage unavailable')

    def test_provider_usage_fixture_renders_tokens_and_cost(self):
        events = [
            ('evidence', {'outcome': 'Grounded', 'provider': 'gpt-4o-mini', 'engine': 'Qdrant'}),
            ('delta', {'text': 'Open Billing & payments.'}),
            ('metrics', {'first': 120, 'total': 250, 'input': 200, 'output': 20,
                         'cost': 0.000042, 'modelStatus': 'called'}),
        ]
        stream = ''.join(f'event: {event}\ndata: {json.dumps(data)}\n\n' for event, data in events)
        self.page.route('**/api/chat', lambda route: route.fulfill(
            status=200, content_type='text/event-stream', body=stream,
        ))
        self.page.goto(self.base + '/support')
        self.send(self.page, 'Where can I download my billing invoices?')
        expect(self.wait_for_reply(self.page)).to_contain_text('Open Billing')
        expect(self.page.locator('.metrics')).to_contain_text('200 / 20')
        expect(self.page.locator('.metrics')).to_contain_text('$0.00004')
        expect(self.page.locator('.evidence')).to_contain_text('gpt-4o-mini')

    def test_low_confidence_and_expired_case(self):
        self.page.goto(self.base + '/support')
        self.send(self.page, 'How far is the moon?')
        reply = self.wait_for_reply(self.page)
        expect(reply.locator('.outcome')).to_have_text('Contact support')
        expect(reply).to_contain_text(re.compile(r'simulated support handoff was recorded as ES-[A-F0-9]{16}'))
        expect(reply.get_by_role('link', name='Contact PolicyTrellis')).to_be_visible()
        expect(self.page.locator('.evidence')).to_contain_text('Below grounding threshold')
        self.page.get_by_label('Workflow test profile').select_option('pro-expired')
        self.send(self.page, 'Open a support case for an account login issue.')
        expect(self.wait_for_reply(self.page)).to_contain_text('This contract is expired')
        expect(self.page.locator('.steps li.done')).to_contain_text(
            ['Verify identity', 'Check plan tier', 'Check contract', 'Search policy index', 'Record support handoff'],
        )

    def test_portal_account_lifecycle(self):
        self.page.goto(self.base + '/#register')
        form = self.page.locator('.auth-form')
        form.get_by_label('Display name').fill('QA Member')
        email = f'qa-{uuid4().hex}@example.com'
        form.get_by_label('Email address').fill(email)
        form.get_by_label('Create a password').fill('Practice password 301!')
        form.get_by_label('Confirm password').fill('Practice password 301!')
        form.get_by_role('button', name='Create account').click()
        expect(self.page.get_by_role('button', name='Sign out')).to_be_visible()
        self.page.goto(self.base + '/#policies')
        expect(self.page.get_by_text('You don’t have any policies yet.')).to_be_visible()
        self.page.goto(self.base + '/#details')
        phone = self.page.locator('input[name="phone"]')
        phone.fill('3145550123')
        self.page.get_by_role('button', name='Save details').click()
        expect(self.page.get_by_text('Contact & insurance details saved.')).to_be_visible()
        self.page.reload()
        expect(phone).to_have_value(re.compile(r'314\D*555\D*0123'))
        self.page.goto(self.base + '/#guide/auto/estimates')
        self.page.get_by_role('button', name='Save estimate to my account').click()
        expect(self.page).to_have_url(re.compile(r'/#policies$'))
        self.page.goto(self.base + '/#claims/new')
        self.page.locator('input[name="incident"]').fill('2025-01-02')
        self.page.get_by_label('Incident type').select_option('Vehicle damage')
        self.page.get_by_label('What happened?').fill('Fictional parked vehicle damage for QA.')
        self.page.get_by_role('button', name='Save claim record').click()
        expect(self.page).to_have_url(re.compile(r'/#claims/CLM-[A-Z0-9]+$'))
        reference = self.page.url.rsplit('/', 1)[1]
        self.page.get_by_role('searchbox', name='Claim reference').fill(reference.lower().replace('-', ' '))
        self.page.get_by_role('button', name='Track claim', exact=True).click()
        result = self.page.locator('#claim-search-result')
        expect(result).to_contain_text(reference + ' is ')
        self.page.get_by_role('searchbox', name='Claim reference').fill('CLM-ZZZZZZZZ')
        self.page.get_by_role('button', name='Track claim', exact=True).click()
        expect(result).to_contain_text('No matching claim')
        self.page.get_by_role('button', name='Sign out').click()
        expect(self.page.get_by_role('button', name='Sign out')).to_have_count(0)
        self.page.goto(self.base + '/#policies')
        expect(self.page.locator('.auth-form').get_by_label('Email address')).to_be_visible()

    def test_guest_can_create_account_then_sign_back_in(self):
        self.page.goto(self.base + '/#signin')
        self.page.get_by_role('button', name='Continue as guest').click()
        header = self.page.locator('#identity')
        expect(header.get_by_role('link', name='Create account', exact=True)).to_be_visible()
        expect(header.get_by_role('button', name='Sign out')).to_have_count(0)
        self.page.get_by_role('link', name='View your policy').click()
        header.get_by_role('link', name='Create account', exact=True).click()
        form = self.page.locator('.auth-form')
        email = f'qa-{uuid4().hex}@example.test'
        password = 'Practice password 301!'
        form.get_by_label('Display name').fill('Returning QA Member')
        form.get_by_label('Email address').fill(email)
        form.get_by_label('Create a password').fill(password)
        form.get_by_label('Confirm password').fill('Different password 301!')
        form.get_by_role('button', name='Create account').click()
        expect(form.get_by_role('alert')).to_have_text('Passwords do not match.')
        form.get_by_label('Confirm password').fill(password)
        form.get_by_role('button', name='Create account').click()
        expect(self.page).to_have_url(re.compile(r'/#policies$'))
        expect(header.get_by_text('Your profile')).to_be_visible()
        expect(self.page.get_by_text('You don’t have any policies yet.')).to_be_visible()
        header.get_by_role('button', name='Sign out').click()
        header.get_by_role('link', name='Sign in', exact=True).click()
        form.get_by_label('Email address').fill(email)
        form.get_by_label('Password').fill('Incorrect password 999!')
        form.get_by_role('button', name='Sign in', exact=True).click()
        expect(form.get_by_role('alert')).to_have_text('Email or password is incorrect.')
        expect(header.get_by_role('link', name='Create account', exact=True)).to_be_visible()
        form.get_by_label('Password').fill(password)
        form.get_by_role('button', name='Sign in', exact=True).click()
        expect(self.page.get_by_role('heading', name='Member center')).to_be_visible()
        self.page.reload()
        expect(header.get_by_role('button', name='Sign out')).to_be_visible()

    def test_static_host_response_has_actionable_account_error(self):
        self.page.route('**/api/auth/login', lambda route: route.fulfill(
            status=200, content_type='text/html', body='<html><body>Portal</body></html>',
        ))
        self.page.goto(self.base + '/#signin')
        form = self.page.locator('.auth-form')
        form.get_by_label('Email address').fill('someone@example.test')
        form.get_by_label('Password').fill('Practice password 301!')
        form.get_by_role('button', name='Sign in', exact=True).click()
        expect(form.get_by_role('alert')).to_contain_text('Open the deployed PolicyTrellis website')
        expect(self.page.locator('#identity').get_by_role('link', name='Create account')).to_be_visible()

    def check_embedded_sign_in_guidance(self, prompt):
        self.page.goto(self.base + '/')
        self.page.locator('#support-launch').click()
        frame = self.page.frame_locator('iframe[title="SmartSupport conversation"]')
        self.send(frame, prompt)
        answer = self.wait_for_reply(frame)
        links = answer.get_by_role('link')
        actual_links = [(link.inner_text(), link.get_attribute('href')) for link in links.all()]
        self.assertIn(('Open sign-in help', '/#guidance/recovery'), actual_links)
        answer.get_by_role('link', name='Open sign-in help').click()
        expect(self.page).to_have_url(re.compile(r'/#guidance/recovery$'))
        expect(self.page.locator('#support-dialog')).to_be_hidden()

    def test_embedded_chat_explicit_sign_in_guidance(self):
        self.check_embedded_sign_in_guidance('I forgot my password. How can I sign in?')

    def test_embedded_chat_account_login_help_regression(self):
        self.check_embedded_sign_in_guidance('Account login help')

    def test_follow_up_reuses_pet_topic_regression(self):
        self.page.goto(self.base + '/support')
        self.send(self.page, 'What does pet insurance cover?')
        expect(self.wait_for_reply(self.page)).to_contain_text('Pet insurance')
        self.send(self.page, 'And what documents do I need?')
        answer = self.wait_for_reply(self.page).locator('.message-text').inner_text()
        self.assertIn('Pet name, species, breed', answer)
        self.assertIn('veterinarian contact details', answer)
        expect(self.page.locator('.message.agent').last.get_by_role(
            'link', name='Open document checklist',
        )).to_have_attribute('href', '/#guide/pet/documents')

    def test_voice_caption_interrupt_and_context(self):
        self.page.add_init_script(VOICE_FIXTURE)
        self.page.goto(self.base + '/support')
        self.send(self.page, 'What does pet insurance cover?')
        self.wait_for_reply(self.page)
        body_requests = []
        self.page.on('request', lambda req: body_requests.append(req.post_data_json)
                     if req.url.endswith('/api/chat') else None)
        self.page.get_by_role('button', name='Live voice').click()
        expect(self.page.get_by_text('Listening for one question')).to_be_visible()
        self.page.wait_for_function("document.querySelector('.waveform i').style.height !== ''")
        self.page.evaluate("qaRecognition.words('And what', false)")
        expect(self.page.locator('.voice-caption')).to_have_text('And what')
        self.page.evaluate("qaRecognition.words('And what documents do I need?', true)")
        expect(self.page.get_by_text('Reply playing · Microphone off')).to_be_visible(timeout=12000)
        self.assertTrue(self.page.evaluate('qaSpeech.said.at(-1)').strip())
        self.assertEqual(self.page.evaluate('qaVoiceTrack.readyState'), 'ended')
        self.assertEqual(len(body_requests), 1)
        self.assertEqual(body_requests[0]['previous'], 'What does pet insurance cover?')
        self.page.get_by_role('button', name='Interrupt and ask').click()
        expect(self.page.get_by_text('Listening for one question')).to_be_visible()
        self.assertGreater(self.page.evaluate('qaSpeech.cancelled'), 0)
        self.page.get_by_role('button', name='Chat', exact=True).click()
        expect(self.page.locator('.message.user')).to_have_count(2)
        self.page.reload()
        expect(self.page.locator('.message.user')).to_have_count(2)


if __name__ == '__main__':
    unittest.main(verbosity=2)
