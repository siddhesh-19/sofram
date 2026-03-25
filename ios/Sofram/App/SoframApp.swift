import SwiftData
import SwiftUI

@main
struct SoframApp: App {
    @StateObject private var sessionStore: SessionStore
    private let cacheStore: CacheStore

    init() {
        let cacheStore = CacheStore()
        self.cacheStore = cacheStore
        _sessionStore = StateObject(wrappedValue: SessionStore(cacheStore: cacheStore))
    }

    var body: some Scene {
        WindowGroup {
            RootView()
                .environmentObject(sessionStore)
                .modelContainer(cacheStore.modelContainer)
        }
    }
}
