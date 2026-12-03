import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createVoiceCapture } from './voice-capture.js';

function setup(t) {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const events = [];
  const recognition = {
    start() { events.push('start'); },
    stop() { events.push('stop'); },
    abort() { events.push('abort'); },
  };
  const capture = createVoiceCapture(recognition, {
    onCaption: text => events.push(['caption', text]),
    onStopListening: () => events.push('mic off'),
    onFinish: (...result) => events.push(['finish', ...result]),
  });
  return { events, recognition, capture };
}

const result = (transcript, isFinal = false) => Object.assign([{ transcript }], { isFinal });

test('one voice turn captions interim text, releases the mic at speech end, then sends exactly once', t => {
  const { events, recognition, capture } = setup(t);
  capture.start();
  assert.equal(recognition.continuous, false);
  assert.equal(recognition.interimResults, true);
  recognition.onresult({ results:[result('నా ప్రస్తుత ప్లాన్')] });
  recognition.onspeechend();
  assert.deepEqual(events, ['start',['caption','నా ప్రస్తుత ప్లాన్'],'stop']);
  const lateEnd = recognition.onend;
  recognition.onaudioend();
  recognition.onresult({ results:[result('నా ప్రస్తుత ప్లాన్ ఏమిటి?', true)] });
  lateEnd();
  lateEnd();
  t.mock.timers.tick(20000);
  assert.deepEqual(events.slice(-3), [
    ['caption','నా ప్రస్తుత ప్లాన్ ఏమిటి?'],'abort',['finish','నా ప్రస్తుత ప్లాన్ ఏమిటి?','',false],
  ]);
  assert.equal(events.filter(event => event === 'start').length, 1);
  assert.equal(recognition.onresult, null);
});

test('silence and missing browser end events cannot leave capture running', t => {
  const { events, capture } = setup(t);
  capture.start();
  t.mock.timers.tick(12000);
  assert.deepEqual(events, ['start','stop']);
  t.mock.timers.tick(1800);
  assert.equal(events.at(-3), 'mic off');
  assert.equal(events.at(-2), 'abort');
  assert.equal(events.at(-1)[1], '');
  assert.match(events.at(-1)[2], /transcribe/);
});

test('recognition can open the microphone on browsers without audio track input support', t => {
  const { events, recognition, capture } = setup(t);
  recognition.start = input => {
    if (input) throw new TypeError('Track input is unsupported');
    events.push('start');
  };
  capture.start({ kind: 'audio', readyState: 'live' });
  recognition.onresult({ results: [result('Can I pay annually?', true)] });
  assert.deepEqual(events, ['start', ['caption', 'Can I pay annually?'], 'mic off', 'abort', ['finish', 'Can I pay annually?', '', false]]);
});

test('finishing a question stops the waveform track before submitting and ignores late browser events', t => {
  const { events, recognition, capture } = setup(t);
  const track = { kind: 'audio', readyState: 'live' };
  recognition.start = input => events.push(['start', input]);
  capture.start(track);
  assert.equal(events[0][1], track);
  recognition.onresult({ results: [result('What is my current plan?')] });
  capture.finishQuestion();
  const end = recognition.onend;
  recognition.onresult({ results: [result('What is my current plan?', true)] });
  end();
  end();
  assert.equal(events.filter(event => event === 'mic off').length, 1);
  assert.deepEqual(events.filter(event => event[0] === 'finish'), [
    ['finish', 'What is my current plan?', '', false],
  ]);
  assert.ok(events.indexOf('mic off') < events.length - 1);
});

test('cancel discards partial speech without sending a question', t => {
  const { events, recognition, capture } = setup(t);
  capture.start();
  recognition.onresult({ results:[result('Background conversation')] });
  capture.cancel();
  t.mock.timers.tick(20000);
  assert.deepEqual(events.slice(-3), ['mic off','abort',['finish','','',true]]);
});

test('a browser network failure releases the microphone and ends the turn', t => {
  const { events, recognition, capture } = setup(t);
  capture.start();
  recognition.onerror({error:'network'});
  assert.deepEqual(events.slice(0,3), ['start','mic off','abort']);
  assert.match(events.at(-1)[2], /speech service/);
});
