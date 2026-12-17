import Foundation
import AVFoundation
import MediaPlayer
import Capacitor

@objc(SugarNativeAudioPlugin)
public class SugarNativeAudioPlugin: CAPPlugin, CAPBridgedPlugin {
    public let identifier = "SugarNativeAudioPlugin"
    public let jsName = "SugarNativeAudio"
    public let pluginMethods: [CAPPluginMethod] = [
        CAPPluginMethod(name: "requestAudioPermissions", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "checkAudioPermissions", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "checkOverlayPermission", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "requestOverlayPermission", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "minimizeApp", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "getSystemInsets", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "setSystemBarStyle", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "probeAudioTrackSpecs", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "pickScanFolder", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "readTrackHeaderBytes", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "scanDeviceAudio", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "updatePlaybackState", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "updateNotificationLyric", returnType: CAPPluginReturnPromise)
    ]

    private var remoteConfigured = false

    public override func load() {
        super.load()
        configureAudioSession()
        setupRemoteCommandCenter()
    }

    private func configureAudioSession() {
        do {
            let session = AVAudioSession.sharedInstance()
            try session.setCategory(.playback, mode: .default, options: [.allowAirPlay, .allowBluetoothA2DP])
            try session.setActive(true)
        } catch {
            NSLog("SugarNativeAudio: AVAudioSession error %@", error.localizedDescription)
        }
    }

    private func setupRemoteCommandCenter() {
        guard !remoteConfigured else { return }
        remoteConfigured = true
        let center = MPRemoteCommandCenter.shared()

        center.playCommand.isEnabled = true
        center.playCommand.addTarget { [weak self] _ in
            self?.notifyListeners("mediaCommand", data: ["action": "play"])
            return .success
        }

        center.pauseCommand.isEnabled = true
        center.pauseCommand.addTarget { [weak self] _ in
            self?.notifyListeners("mediaCommand", data: ["action": "pause"])
            return .success
        }

        center.togglePlayPauseCommand.isEnabled = true
        center.togglePlayPauseCommand.addTarget { [weak self] _ in
            self?.notifyListeners("mediaCommand", data: ["action": "toggle"])
            return .success
        }

        center.nextTrackCommand.isEnabled = true
        center.nextTrackCommand.addTarget { [weak self] _ in
            self?.notifyListeners("mediaCommand", data: ["action": "next"])
            return .success
        }

        center.previousTrackCommand.isEnabled = true
        center.previousTrackCommand.addTarget { [weak self] _ in
            self?.notifyListeners("mediaCommand", data: ["action": "previous"])
            return .success
        }

        center.changePlaybackPositionCommand.isEnabled = true
        center.changePlaybackPositionCommand.addTarget { [weak self] event in
            if let posEvent = event as? MPChangePlaybackPositionCommandEvent {
                self?.notifyListeners("mediaCommand", data: [
                    "action": "seek",
                    "position": posEvent.positionTime
                ])
                return .success
            }
            return .commandFailed
        }
    }

    @objc func checkAudioPermissions(_ call: CAPPluginCall) {
        let status = MPMediaLibrary.authorizationStatus()
        let granted = status == .authorized
        call.resolve([
            "granted": granted,
            "status": granted ? "granted" : "prompt"
        ])
    }

    @objc func requestAudioPermissions(_ call: CAPPluginCall) {
        MPMediaLibrary.requestAuthorization { status in
            let granted = status == .authorized
            call.resolve([
                "granted": granted,
                "status": granted ? "granted" : "denied"
            ])
        }
    }

    @objc func checkOverlayPermission(_ call: CAPPluginCall) {
        call.resolve(["granted": true])
    }

    @objc func requestOverlayPermission(_ call: CAPPluginCall) {
        call.resolve(["granted": true])
    }

    @objc func minimizeApp(_ call: CAPPluginCall) {
        call.resolve()
    }

    @objc func pickScanFolder(_ call: CAPPluginCall) {
        call.resolve(["cancelled": true])
    }

    @objc func readTrackHeaderBytes(_ call: CAPPluginCall) {
        call.resolve(["base64": ""])
    }

    @objc func scanDeviceAudio(_ call: CAPPluginCall) {
        // iOS primarily imports folders/files via UIDocumentPicker / Files app
        call.resolve(["files": []])
    }

    @objc func updatePlaybackState(_ call: CAPPluginCall) {
        configureAudioSession()
        let title = call.getString("title") ?? "Sugar Player"
        let artist = call.getString("artist") ?? ""
        let album = call.getString("album") ?? ""
        let lyric = call.getString("currentLyric") ?? ""
        let isPlaying = call.getBool("isPlaying") ?? false
        let duration = call.getDouble("duration") ?? 0
        let position = call.getDouble("position") ?? 0

        var info: [String: Any] = [
            MPMediaItemPropertyTitle: title,
            MPMediaItemPropertyArtist: lyric.isEmpty ? artist : "\(artist) · \(lyric)",
            MPMediaItemPropertyAlbumTitle: album,
            MPMediaItemPropertyPlaybackDuration: duration,
            MPNowPlayingInfoPropertyElapsedPlaybackTime: position,
            MPNowPlayingInfoPropertyPlaybackRate: isPlaying ? 1.0 : 0.0
        ]

        if let coverB64 = call.getString("coverBase64"),
           let data = Data(base64Encoded: coverB64),
           let image = UIImage(data: data) {
            let artwork = MPMediaItemArtwork(boundsSize: image.size) { _ in image }
            info[MPMediaItemPropertyArtwork] = artwork
        }

        DispatchQueue.main.async {
            MPNowPlayingInfoCenter.default().nowPlayingInfo = info
        }
        call.resolve()
    }

    @objc func updateNotificationLyric(_ call: CAPPluginCall) {
        let lyric = call.getString("lyric") ?? ""
        if !lyric.isEmpty {
            DispatchQueue.main.async {
                var info = MPNowPlayingInfoCenter.default().nowPlayingInfo ?? [:]
                info[MPMediaItemPropertyAlbumTitle] = lyric
                MPNowPlayingInfoCenter.default().nowPlayingInfo = info
            }
        }
        call.resolve()
    }

    @objc func getSystemInsets(_ call: CAPPluginCall) {
        call.resolve(["top": 0, "bottom": 0])
    }

    @objc func setSystemBarStyle(_ call: CAPPluginCall) {
        call.resolve()
    }

    @objc func probeAudioTrackSpecs(_ call: CAPPluginCall) {
        call.resolve([:])
    }
}
