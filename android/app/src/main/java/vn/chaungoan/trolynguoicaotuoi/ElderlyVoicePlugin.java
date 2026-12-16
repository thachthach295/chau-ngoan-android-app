package vn.chaungoan.trolynguoicaotuoi;

import android.Manifest;
import android.content.Intent;
import android.media.MediaRecorder;
import android.os.Build;
import android.os.Bundle;
import android.speech.RecognitionListener;
import android.speech.RecognizerIntent;
import android.speech.SpeechRecognizer;
import android.speech.tts.TextToSpeech;
import android.speech.tts.UtteranceProgressListener;
import android.util.Base64;
import com.getcapacitor.JSObject;
import com.getcapacitor.PermissionState;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import com.getcapacitor.annotation.Permission;
import com.getcapacitor.annotation.PermissionCallback;
import java.io.ByteArrayOutputStream;
import java.io.File;
import java.io.FileInputStream;
import java.io.IOException;
import java.util.ArrayList;
import java.util.Locale;
import java.util.UUID;

/**
 * Plugin Native Android thuần SDK (không phụ thuộc thư viện bên thứ ba) hỗ trợ người cao tuổi:
 * 1. Đọc câu trả lời chậm rãi bằng tiếng Việt (Android TextToSpeech)
 * 2. Ghi âm giọng nói chuẩn AAC (.m4a) trả về Base64 gửi Gemini Audio
 * 3. Nhận diện giọng nói tiếng Việt trực tiếp trên máy (Android SpeechRecognizer)
 */
@CapacitorPlugin(
    name = "ElderlyVoice",
    permissions = {
        @Permission(alias = ElderlyVoicePlugin.MICROPHONE, strings = { Manifest.permission.RECORD_AUDIO })
    }
)
public class ElderlyVoicePlugin extends Plugin {

    static final String MICROPHONE = "microphone";

    private TextToSpeech tts;
    private boolean ttsReady = false;
    private PluginCall activeSpeakCall;

    private MediaRecorder mediaRecorder;
    private File currentRecordingFile;

    private SpeechRecognizer speechRecognizer;
    private PluginCall activeSpeechCall;

    @Override
    public void load() {
        super.load();
        initTts();
    }

    private void initTts() {
        if (tts != null) return;
        tts = new TextToSpeech(getContext(), status -> {
            if (status == TextToSpeech.SUCCESS) {
                Locale viLocale = Locale.forLanguageTag("vi-VN");
                int langResult = tts.setLanguage(viLocale);
                ttsReady = (langResult != TextToSpeech.LANG_MISSING_DATA && langResult != TextToSpeech.LANG_NOT_SUPPORTED);
                if (!ttsReady) {
                    // Nếu thiết bị chưa cài gói tiếng Việt, vẫn giữ sẵn engine mặc định
                    ttsReady = true;
                }
                tts.setOnUtteranceProgressListener(new UtteranceProgressListener() {
                    @Override
                    public void onStart(String utteranceId) {}

                    @Override
                    public void onDone(String utteranceId) {
                        resolveSpeakCall();
                    }

                    @Override
                    @SuppressWarnings("deprecation")
                    public void onError(String utteranceId) {
                        resolveSpeakCall();
                    }

                    @Override
                    public void onError(String utteranceId, int errorCode) {
                        resolveSpeakCall();
                    }
                });
            }
        });
    }

    private synchronized void resolveSpeakCall() {
        if (activeSpeakCall != null) {
            PluginCall call = activeSpeakCall;
            activeSpeakCall = null;
            call.resolve();
        }
    }

    @PluginMethod
    public void speak(PluginCall call) {
        String text = call.getString("text", "");
        Float rateObj = call.getFloat("rate", 0.85f);
        float rate = rateObj != null ? rateObj : 0.85f;

        if (text == null || text.trim().isEmpty()) {
            call.resolve();
            return;
        }

        if (tts == null) {
            initTts();
        }

        if (!ttsReady || tts == null) {
            call.reject("Bộ đọc giọng nói trên điện thoại chưa sẵn sàng.");
            return;
        }

        resolveSpeakCall();
        activeSpeakCall = call;

        tts.stop();
        tts.setSpeechRate(Math.max(0.5f, Math.min(1.5f, rate)));
        tts.setPitch(1.0f);

        String utteranceId = UUID.randomUUID().toString();
        String limited = text.length() > 3800 ? text.substring(0, 3800) : text;
        tts.speak(limited, TextToSpeech.QUEUE_FLUSH, null, utteranceId);
    }

    @PluginMethod
    public void stopSpeaking(PluginCall call) {
        if (tts != null) {
            tts.stop();
        }
        resolveSpeakCall();
        call.resolve();
    }

    @PluginMethod
    public void startRecording(PluginCall call) {
        if (getPermissionState(MICROPHONE) != PermissionState.GRANTED) {
            requestPermissionForAlias(MICROPHONE, call, "micPermissionForRecord");
            return;
        }
        beginRecording(call);
    }

    @PermissionCallback
    private void micPermissionForRecord(PluginCall call) {
        if (getPermissionState(MICROPHONE) == PermissionState.GRANTED) {
            beginRecording(call);
        } else {
            call.reject("Chưa được cấp quyền sử dụng Micro.");
        }
    }

    @SuppressWarnings("deprecation")
    private void beginRecording(PluginCall call) {
        releaseRecorder();
        try {
            File outFile = new File(getContext().getCacheDir(), "chau_ngoan_voice_" + System.currentTimeMillis() + ".m4a");
            MediaRecorder recorder = (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S)
                ? new MediaRecorder(getContext())
                : new MediaRecorder();

            recorder.setAudioSource(MediaRecorder.AudioSource.MIC);
            recorder.setOutputFormat(MediaRecorder.OutputFormat.MPEG_4);
            recorder.setAudioEncoder(MediaRecorder.AudioEncoder.AAC);
            recorder.setAudioSamplingRate(16000);
            recorder.setAudioEncodingBitRate(48000);
            recorder.setOutputFile(outFile.getAbsolutePath());
            recorder.prepare();
            recorder.start();

            mediaRecorder = recorder;
            currentRecordingFile = outFile;
            call.resolve();
        } catch (Exception e) {
            releaseRecorder();
            call.reject("Không bắt đầu ghi âm được: " + e.getMessage());
        }
    }

    @PluginMethod
    public void stopRecording(PluginCall call) {
        boolean cancel = Boolean.TRUE.equals(call.getBoolean("cancel", false));
        File recordedFile = currentRecordingFile;

        if (mediaRecorder != null) {
            try {
                mediaRecorder.stop();
            } catch (RuntimeException ignored) {
                // Xảy ra khi người dùng bấm dừng quá nhanh (< 0.5 giây)
            }
            releaseRecorder();
        }

        if (cancel || recordedFile == null || !recordedFile.exists()) {
            deleteQuietly(recordedFile);
            JSObject empty = new JSObject();
            empty.put("base64", "");
            empty.put("mimeType", "audio/mp4");
            call.resolve(empty);
            return;
        }

        try {
            byte[] bytes = readAllBytes(recordedFile);
            deleteQuietly(recordedFile);
            JSObject res = new JSObject();
            res.put("base64", Base64.encodeToString(bytes, Base64.NO_WRAP));
            res.put("mimeType", "audio/mp4");
            call.resolve(res);
        } catch (IOException e) {
            deleteQuietly(recordedFile);
            call.reject("Không đọc được tệp ghi âm: " + e.getMessage());
        }
    }

    @PluginMethod
    public void recognizeSpeechOnce(PluginCall call) {
        if (getPermissionState(MICROPHONE) != PermissionState.GRANTED) {
            requestPermissionForAlias(MICROPHONE, call, "micPermissionForSpeech");
            return;
        }
        startSpeechRecognitionInternal(call);
    }

    @PermissionCallback
    private void micPermissionForSpeech(PluginCall call) {
        if (getPermissionState(MICROPHONE) == PermissionState.GRANTED) {
            startSpeechRecognitionInternal(call);
        } else {
            call.reject("Chưa được cấp quyền sử dụng Micro.");
        }
    }

    private void startSpeechRecognitionInternal(PluginCall call) {
        String lang = call.getString("language", "vi-VN");
        getActivity().runOnUiThread(() -> {
            if (!SpeechRecognizer.isRecognitionAvailable(getContext())) {
                call.reject("Điện thoại chưa có dịch vụ nhận diện giọng nói Google.");
                return;
            }

            destroySpeechRecognizer();
            activeSpeechCall = call;

            speechRecognizer = SpeechRecognizer.createSpeechRecognizer(getContext());
            speechRecognizer.setRecognitionListener(new RecognitionListener() {
                @Override public void onReadyForSpeech(Bundle params) {}
                @Override public void onBeginningOfSpeech() {}
                @Override public void onRmsChanged(float rmsdB) {}
                @Override public void onBufferReceived(byte[] buffer) {}
                @Override public void onEndOfSpeech() {}
                @Override public void onPartialResults(Bundle partialResults) {}
                @Override public void onEvent(int eventType, Bundle params) {}

                @Override
                public void onError(int error) {
                    if (activeSpeechCall != null) {
                        PluginCall c = activeSpeechCall;
                        activeSpeechCall = null;
                        JSObject out = new JSObject();
                        out.put("text", "");
                        out.put("errorCode", error);
                        c.resolve(out);
                    }
                    destroySpeechRecognizer();
                }

                @Override
                public void onResults(Bundle results) {
                    ArrayList<String> matches = results.getStringArrayList(SpeechRecognizer.RESULTS_RECOGNITION);
                    String best = (matches != null && !matches.isEmpty()) ? matches.get(0) : "";
                    if (activeSpeechCall != null) {
                        PluginCall c = activeSpeechCall;
                        activeSpeechCall = null;
                        JSObject out = new JSObject();
                        out.put("text", best);
                        c.resolve(out);
                    }
                    destroySpeechRecognizer();
                }
            });

            Intent intent = new Intent(RecognizerIntent.ACTION_RECOGNIZE_SPEECH);
            intent.putExtra(RecognizerIntent.EXTRA_LANGUAGE_MODEL, RecognizerIntent.LANGUAGE_MODEL_FREE_FORM);
            intent.putExtra(RecognizerIntent.EXTRA_LANGUAGE, lang);
            intent.putExtra(RecognizerIntent.EXTRA_LANGUAGE_PREFERENCE, lang);
            intent.putExtra(RecognizerIntent.EXTRA_MAX_RESULTS, 1);
            intent.putExtra(RecognizerIntent.EXTRA_SPEECH_INPUT_COMPLETE_SILENCE_LENGTH_MILLIS, 2200L);
            intent.putExtra(RecognizerIntent.EXTRA_SPEECH_INPUT_POSSIBLY_COMPLETE_SILENCE_LENGTH_MILLIS, 1800L);

            speechRecognizer.startListening(intent);
        });
    }

    @PluginMethod
    public void cancelSpeechRecognition(PluginCall call) {
        getActivity().runOnUiThread(() -> {
            if (activeSpeechCall != null) {
                PluginCall c = activeSpeechCall;
                activeSpeechCall = null;
                JSObject out = new JSObject();
                out.put("text", "");
                c.resolve(out);
            }
            destroySpeechRecognizer();
            call.resolve();
        });
    }

    private void releaseRecorder() {
        if (mediaRecorder != null) {
            try {
                mediaRecorder.reset();
                mediaRecorder.release();
            } catch (Exception ignored) {}
            mediaRecorder = null;
        }
        currentRecordingFile = null;
    }

    private void destroySpeechRecognizer() {
        if (speechRecognizer != null) {
            try {
                speechRecognizer.cancel();
                speechRecognizer.destroy();
            } catch (Exception ignored) {}
            speechRecognizer = null;
        }
    }

    private static void deleteQuietly(File f) {
        if (f != null && f.exists()) {
            //noinspection ResultOfMethodCallIgnored
            f.delete();
        }
    }

    private static byte[] readAllBytes(File file) throws IOException {
        try (FileInputStream fis = new FileInputStream(file); ByteArrayOutputStream bos = new ByteArrayOutputStream()) {
            byte[] buf = new byte[8192];
            int n;
            while ((n = fis.read(buf)) != -1) {
                bos.write(buf, 0, n);
            }
            return bos.toByteArray();
        }
    }

    @Override
    protected void handleOnDestroy() {
        releaseRecorder();
        destroySpeechRecognizer();
        if (tts != null) {
            tts.stop();
            tts.shutdown();
            tts = null;
        }
        super.handleOnDestroy();
    }
}
