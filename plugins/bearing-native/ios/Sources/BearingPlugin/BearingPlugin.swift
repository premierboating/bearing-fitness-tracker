import Foundation
import AVFoundation
import UIKit
import Capacitor
import ActivityKit
import HealthKit

/*
 Bearing's own native bits, reachable from the web code as Capacitor.Plugins.Bearing.

 play({name})      Plays a sound file shipped with the web assets (public/<name>) through the phone's media output:
                   over the ring/silent switch, through headphones or earbuds when they are connected, mixed with
                   whatever else is playing, which is turned down for the moment the sound lasts and then restored.
                   Resolves with the output route and the media volume so the app can tell the person what happened.
 keepAwake({on})   Keeps the screen on while a workout is running.
 liveActivity({action, workout, started, exercise, detail, restStart, restEnd, paused, done})
                   Starts or updates the Live Activity for the workout in progress (lock screen and Dynamic Island),
                   or ends it with action "end". Times are milliseconds since 1970, as JavaScript hands them over.
 health({action, since})
                   Apple Health. "status" says whether Health exists on this device; "request" asks to read workouts,
                   heart rate, distance and energy (Health never says whether reading was allowed, so the answer is
                   only that the prompt ran); "workouts" returns the workouts recorded since a time in milliseconds,
                   newest last, each with its type, times, distance in meters, energy and average heart rate.
                   Needs the HealthKit entitlement on the App ID and the usage strings in Info.plist.
 */
@objc(BearingPlugin)
public class BearingPlugin: CAPPlugin, CAPBridgedPlugin {
    public let identifier = "BearingPlugin"
    public let jsName = "Bearing"
    public let pluginMethods: [CAPPluginMethod] = [
        CAPPluginMethod(name: "play", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "keepAwake", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "liveActivity", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "health", returnType: CAPPluginReturnPromise)
    ]
    private lazy var healthStore = HKHealthStore()
    private var player: AVAudioPlayer?
    private var releaseWork: DispatchWorkItem?

    @objc public func play(_ call: CAPPluginCall) {
        let name = call.getString("name") ?? "chime.wav"
        guard name.range(of: "^[A-Za-z0-9_-]+\\.(wav|caf|aiff|m4a|mp3)$", options: .regularExpression) != nil,
              let base = Bundle.main.resourcePath else {
            call.reject("bad sound name")
            return
        }
        let url = URL(fileURLWithPath: base).appendingPathComponent("public").appendingPathComponent(name)
        guard FileManager.default.fileExists(atPath: url.path) else {
            call.reject("missing sound: " + name)
            return
        }
        DispatchQueue.main.async {
            let session = AVAudioSession.sharedInstance()
            do {
                try session.setCategory(.playback, mode: .default, options: [.mixWithOthers, .duckOthers])
                try session.setActive(true)
            } catch {
                // keep going: the player may still manage with whatever category is active
            }
            do {
                let p = try AVAudioPlayer(contentsOf: url)
                p.volume = 1.0
                p.prepareToPlay()
                p.play()
                self.player = p
                self.releaseWork?.cancel()
                let work = DispatchWorkItem { [weak self] in self?.release() }
                self.releaseWork = work
                DispatchQueue.main.asyncAfter(deadline: .now() + p.duration + 0.25, execute: work)
                let out = session.currentRoute.outputs.first
                call.resolve([
                    "route": out?.portType.rawValue ?? "",
                    "routeName": out?.portName ?? "",
                    "volume": Double(session.outputVolume),
                    "duration": p.duration
                ])
            } catch {
                self.release()
                call.reject("could not play: " + error.localizedDescription)
            }
        }
    }

    /* Done playing: let go of the session so other audio comes back up to full volume. */
    private func release() {
        player = nil
        releaseWork = nil
        try? AVAudioSession.sharedInstance().setActive(false, options: [.notifyOthersOnDeactivation])
    }

    @objc public func keepAwake(_ call: CAPPluginCall) {
        let on = call.getBool("on") ?? true
        DispatchQueue.main.async {
            UIApplication.shared.isIdleTimerDisabled = on
            call.resolve(["on": on])
        }
    }

    /* The Live Activity mirrors the workout: one activity at a time, updated whenever the app has something new to show. */
    @objc public func liveActivity(_ call: CAPPluginCall) {
        guard #available(iOS 16.2, *) else {
            call.resolve(["active": false, "supported": false])
            return
        }
        let action = call.getString("action") ?? "update"
        if action == "end" {
            Task {
                for activity in Activity<RestActivityAttributes>.activities {
                    await activity.end(nil, dismissalPolicy: .immediate)
                }
                call.resolve(["active": false])
            }
            return
        }
        guard ActivityAuthorizationInfo().areActivitiesEnabled else {
            call.resolve(["active": false, "enabled": false])
            return
        }
        let date = { (key: String) -> Date? in
            if let ms = call.getDouble(key), ms > 0 { return Date(timeIntervalSince1970: ms / 1000) }
            return nil
        }
        let state = RestActivityAttributes.ContentState(
            exercise: call.getString("exercise") ?? "",
            detail: call.getString("detail") ?? "",
            restStart: date("restStart"),
            restEnd: date("restEnd"),
            paused: call.getBool("paused") ?? false,
            done: call.getBool("done") ?? false,
            started: date("started") ?? Date()
        )
        let content = ActivityContent(state: state, staleDate: state.restEnd)
        let attributes = RestActivityAttributes(workout: call.getString("workout") ?? "Workout")
        Task {
            let running = Activity<RestActivityAttributes>.activities
            if let activity = running.first {
                await activity.update(content)
                for extra in running.dropFirst() { await extra.end(nil, dismissalPolicy: .immediate) }
                call.resolve(["active": true])
            } else {
                do {
                    _ = try Activity<RestActivityAttributes>.request(attributes: attributes, content: content, pushType: nil)
                    call.resolve(["active": true])
                } catch {
                    call.reject("live activity: " + error.localizedDescription)
                }
            }
        }
    }

    /* Apple Health: read-only, and only what the log can use. */
    @objc public func health(_ call: CAPPluginCall) {
        let action = call.getString("action") ?? "status"
        guard HKHealthStore.isHealthDataAvailable() else {
            call.resolve(["available": false])
            return
        }
        let hr = HKQuantityType.quantityType(forIdentifier: .heartRate)!
        var read: Set<HKObjectType> = [HKObjectType.workoutType(), hr]
        for id in [HKQuantityTypeIdentifier.distanceWalkingRunning, .distanceCycling, .distanceSwimming, .activeEnergyBurned] {
            if let t = HKQuantityType.quantityType(forIdentifier: id) { read.insert(t) }
        }
        if action == "status" {
            call.resolve(["available": true])
            return
        }
        if action == "request" {
            healthStore.requestAuthorization(toShare: nil, read: read) { ok, error in
                if let error = error { call.reject("health: " + error.localizedDescription); return }
                call.resolve(["available": true, "asked": ok])
            }
            return
        }
        let sinceMs = call.getDouble("since") ?? (Date().timeIntervalSince1970 - 30 * 86400) * 1000
        let since = Date(timeIntervalSince1970: sinceMs / 1000)
        let predicate = HKQuery.predicateForSamples(withStart: since, end: Date(), options: .strictStartDate)
        let sort = NSSortDescriptor(key: HKSampleSortIdentifierStartDate, ascending: true)
        let query = HKSampleQuery(sampleType: HKObjectType.workoutType(), predicate: predicate, limit: 120, sortDescriptors: [sort]) { _, samples, error in
            if let error = error { call.reject("health: " + error.localizedDescription); return }
            let workouts = (samples as? [HKWorkout]) ?? []
            var out: [[String: Any]] = []
            let group = DispatchGroup()
            let lock = NSLock()
            for w in workouts {
                var item: [String: Any] = [
                    "id": w.uuid.uuidString,
                    "type": BearingPlugin.activityName(w.workoutActivityType),
                    "raw": Int(w.workoutActivityType.rawValue),
                    "start": w.startDate.timeIntervalSince1970 * 1000,
                    "end": w.endDate.timeIntervalSince1970 * 1000,
                    "duration": w.duration,
                    "source": w.sourceRevision.source.name
                ]
                if let d = w.totalDistance?.doubleValue(for: .meter()) { item["meters"] = d }
                if let e = w.totalEnergyBurned?.doubleValue(for: .kilocalorie()) { item["kcal"] = e }
                if let indoor = w.metadata?[HKMetadataKeyIndoorWorkout] as? Bool { item["indoor"] = indoor }
                group.enter()
                let hrPredicate = HKQuery.predicateForSamples(withStart: w.startDate, end: w.endDate, options: [])
                let stats = HKStatisticsQuery(quantityType: hr, quantitySamplePredicate: hrPredicate, options: .discreteAverage) { _, result, _ in
                    if let avg = result?.averageQuantity()?.doubleValue(for: HKUnit.count().unitDivided(by: .minute())) { item["avgHr"] = avg }
                    lock.lock(); out.append(item); lock.unlock()
                    group.leave()
                }
                self.healthStore.execute(stats)
            }
            group.notify(queue: .main) {
                out.sort { ($0["start"] as? Double ?? 0) < ($1["start"] as? Double ?? 0) }
                call.resolve(["available": true, "workouts": out])
            }
        }
        healthStore.execute(query)
    }

    private static func activityName(_ t: HKWorkoutActivityType) -> String {
        switch t {
        case .running: return "running"
        case .walking: return "walking"
        case .hiking: return "hiking"
        case .cycling: return "cycling"
        case .rowing: return "rowing"
        case .swimming: return "swimming"
        case .elliptical: return "elliptical"
        case .stairClimbing, .stairs: return "stairs"
        case .jumpRope: return "jumprope"
        case .highIntensityIntervalTraining: return "hiit"
        case .mixedCardio, .crossTraining: return "mixedcardio"
        case .functionalStrengthTraining, .traditionalStrengthTraining, .coreTraining: return "strength"
        case .yoga: return "yoga"
        case .pilates: return "pilates"
        case .boxing: return "boxing"
        case .kickboxing: return "kickboxing"
        case .martialArts: return "martialarts"
        case .soccer: return "soccer"
        case .basketball: return "basketball"
        case .tennis: return "tennis"
        case .pickleball: return "pickleball"
        case .golf: return "golf"
        case .climbing: return "climbing"
        case .paddleSports: return "paddle"
        case .surfingSports: return "surfing"
        case .sailing: return "sailing"
        case .downhillSkiing: return "skiing"
        case .snowboarding: return "snowboarding"
        case .crossCountrySkiing: return "xcski"
        case .skatingSports: return "skating"
        case .wheelchairWalkPace, .wheelchairRunPace: return "wheelchair"
        default: return "other"
        }
    }
}
