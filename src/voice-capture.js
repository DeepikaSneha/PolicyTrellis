const maxListenMs = 12000;
const finalResultMs = 1800;

// A capture owns exactly one recognition request and one waveform stream.
export function createVoiceCapture(recognition, { onCaption, onStopListening, onFinish }) {
  let finished = false;
  let ending = false;
  let timer;
  let finalText = '';
  let released = false;
  const release = () => {
    if (released) return;
    released = true;
    onStopListening();
  };
  const removeHandlers = () => {
    recognition.onresult = null;
    recognition.onspeechend = null;
    recognition.onaudioend = null;
    recognition.onend = null;
    recognition.onerror = null;
    recognition.onstart = null;
  };
  function finish(text = '', issue = '', cancelled = false) {
    if (finished) return;
    finished = true;
    clearTimeout(timer);
    removeHandlers();
    release();
    // The callback that sends the question runs only after capture has closed.
    try { recognition.abort(); } catch {}
    onFinish(text, issue, cancelled);
  }
  function stopListening() {
    if (ending || finished) return;
    ending = true;
    clearTimeout(timer);
    timer = setTimeout(() => finish(finalText, finalText ? '' : 'I couldn’t transcribe that. Tap the mic to try again.'), finalResultMs);
    try {
      recognition.stop();
    } catch {
      finish(finalText, finalText ? '' : 'I couldn’t transcribe that. Tap the mic to try again.');
    }
  }

  recognition.continuous = false;
  recognition.interimResults = true;
  recognition.onresult = ({ results }) => {
    const parts = Array.from(results, result => ({
      text: result[0]?.transcript?.trim() ?? '',
      final: result.isFinal,
    }));
    finalText = parts.filter(part => part.final).map(part => part.text).filter(Boolean).join(' ');
    onCaption(parts.map(part => part.text).filter(Boolean).join(' '));
    if (finalText && parts.every(part => part.final)) {
      finish(finalText);
    }
  };
  recognition.onspeechend = stopListening;
  recognition.onaudioend = release;
  recognition.onend = () => finish(finalText, finalText ? '' : 'I didn’t hear a complete question. Tap the mic to try again.');
  recognition.onerror = ({ error }) => {
    const issue = {
      'no-speech': 'I didn’t hear a question. Tap the mic to try again.',
      network: 'The browser’s speech service did not respond. Try again or type your question.',
      'audio-capture': 'The browser couldn’t access a microphone. Check the selected input device.',
      'not-allowed': 'Allow microphone access for PolicyTrellis in your browser settings, then try again.',
      'service-not-allowed': 'This browser blocked speech recognition. Try desktop Chrome or type your question.',
      'language-not-supported': 'Speech recognition for this language did not start. Change the voice language or type your question.',
    }[error];
    finish(finalText, finalText ? '' : issue ?? 'Speech recognition ended. Tap the mic to try again.');
  };

  return {
    start(track) {
      timer = setTimeout(stopListening, maxListenMs);
      try {
        if (track) {
          try {
            recognition.start(track);
          } catch (error) {
            if (error.name !== 'TypeError' && error.name !== 'NotSupportedError') throw error;
            recognition.start();
          }
        } else {
          recognition.start();
        }
      } catch {
        finish('', 'Speech recognition could not start. Tap the mic to try again.');
      }
    },
    finishQuestion: stopListening,
    cancel() { finish('', '', true); },
  };
}
