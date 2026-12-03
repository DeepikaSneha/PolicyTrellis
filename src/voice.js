import { useEffect, useRef, useState } from 'react';
import { createVoiceCapture } from './voice-capture.js';

function startWaveform(stream, level) {
  let audio;
  let frame;
  try {
    audio = new AudioContext();
    audio.resume().catch(() => {});
    const analyser = audio.createAnalyser();
    analyser.fftSize = 256;
    audio.createMediaStreamSource(stream).connect(analyser);
    const samples = new Uint8Array(analyser.fftSize);
    function draw() {
      analyser.getByteTimeDomainData(samples);
      const bars = level.current?.children ?? [];
      for (let i = 0; i < bars.length; i++) {
        const base = Math.floor(i * samples.length / bars.length);
        let peak = 0;
        for (let j = base; j < base + 12 && j < samples.length; j++) {
          peak = Math.max(peak, Math.abs(samples[j] - 128));
        }
        bars[i].style.height = Math.min(31, 3 + peak * 1.1) + 'px';
      }
      frame = requestAnimationFrame(draw);
    }
    draw();
  } catch {
    // Recognition still works if the waveform can't initialize.
  }
  return () => {
    cancelAnimationFrame(frame);
    for (const bar of level.current?.children ?? []) bar.style.height = '';
    audio?.close().catch(() => {});
  };
}

export function useVoice(onUtterance) {
  const policy = document.permissionsPolicy ?? document.featurePolicy;
  const blockedByPolicy = policy?.allowsFeature('microphone') === false;
  const [phase, setPhase] = useState('idle');
  const [caption, setCaption] = useState('');
  const [issue, setIssue] = useState('');
  const [speaking, setSpeaking] = useState(false);
  const active = useRef(null);
  const level = useRef(null);
  const reply = useRef(null);
  const submit = useRef(onUtterance);
  submit.current = onUtterance;

  function silence() {
    if (reply.current) {
      reply.current = null;
      window.speechSynthesis?.cancel();
    }
    setSpeaking(false);
  }

  function stop() {
    active.current?.cancel();
    active.current = null;
    setPhase('idle');
    setCaption('');
    setIssue('');
    silence();
  }

  async function start(language = 'en-US') {
    if (active.current || document.hidden) return;
    silence();
    setCaption('');
    setIssue('');
    const Recognition = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (blockedByPolicy) return;
    if (!Recognition || !navigator.mediaDevices?.getUserMedia) {
      setIssue('Voice requires a secure page and a browser with speech recognition. Try desktop Chrome or type your question.');
      return;
    }

    let stream;
    let stopWaveform;
    let timeout;
    const request = { cancel: clear };
    function releaseMic() {
      stream?.getTracks().forEach(track => track.stop());
      stream = null;
      stopWaveform?.();
      stopWaveform = null;
    }
    function clear() {
      clearTimeout(timeout);
      releaseMic();
      if (active.current === request) active.current = null;
    }
    active.current = request;
    setPhase('starting');
    timeout = setTimeout(() => {
      clear();
      setPhase('idle');
      setIssue('Microphone access timed out. Tap the mic when you’re ready to speak.');
    }, 15000);

    try {
      const input = await navigator.mediaDevices.getUserMedia({audio:{echoCancellation:true,noiseSuppression:true}});
      if (active.current !== request) {
        input.getTracks().forEach(track => track.stop());
        return;
      }
      stream = input;
      clearTimeout(timeout);
      const recognition = new Recognition();
      recognition.lang = language;
      const capture = createVoiceCapture(recognition, {
        onCaption: setCaption,
        onStopListening() {
          releaseMic();
          setPhase('transcribing');
        },
        onFinish(text, error, cancelled) {
          clear();
          setPhase('idle');
          if (cancelled) return;
          setIssue(error);
          setCaption(text);
          if (text) submit.current(text, language);
        },
      });
      request.cancel = capture.cancel;
      request.finishQuestion = capture.finishQuestion;
      stopWaveform = startWaveform(stream, level);
      recognition.onstart = () => setPhase('listening');
      capture.start(stream.getAudioTracks()[0]);
    } catch (error) {
      if (active.current !== request) return;
      clear();
      setPhase('idle');
      setIssue(error.name === 'NotFoundError' ? 'No microphone was found. Connect a microphone and try again.'
        : error.name === 'NotReadableError' ? 'The microphone could not start. Check your device settings and other apps using it.'
        : error.name === 'NotAllowedError' ? 'In Chrome, open the site controls next to the address bar and set Microphone to Allow. On Mac, also check System Settings → Privacy & Security → Microphone for Google Chrome. Then try again.'
        : 'The microphone could not start. Tap the mic to try again.');
    }
  }

  function finishQuestion() { active.current?.finishQuestion?.(); }

  function speak(text, language = 'en-US') {
    if (active.current || !text || !window.speechSynthesis || !window.SpeechSynthesisUtterance) return;
    silence();
    const utterance = new SpeechSynthesisUtterance(text);
    utterance.lang = /[\u0C00-\u0C7F]/u.test(text) ? 'te-IN' : language === 'te-IN' ? 'en-US' : language;
    reply.current = utterance;
    utterance.onend = utterance.onerror = () => {
      if (reply.current !== utterance) return;
      reply.current = null;
      setSpeaking(false);
    };
    setSpeaking(true);
    window.speechSynthesis.speak(utterance);
  }

  useEffect(() => {
    const onHidden = () => { if (document.hidden) stop(); };
    window.addEventListener('pagehide', stop);
    document.addEventListener('visibilitychange', onHidden);
    return () => {
      window.removeEventListener('pagehide', stop);
      document.removeEventListener('visibilitychange', onHidden);
      active.current?.cancel();
      if (reply.current) window.speechSynthesis?.cancel();
    };
  }, []);

  return { enabled:phase !== 'idle', phase, caption, issue, speaking, level, blockedByPolicy, start, stop, finishQuestion, speak, silence };
}
