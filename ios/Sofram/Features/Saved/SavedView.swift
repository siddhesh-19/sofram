import SwiftUI

struct SavedView: View {
    @EnvironmentObject private var session: SessionStore

    var body: some View {
        NavigationStack {
            List(session.savedRestaurants, id: \.id) { restaurant in
                VStack(alignment: .leading, spacing: 6) {
                    Text(restaurant.name)
                        .font(.headline)
                    Text(restaurant.cuisineSummary)
                        .font(.subheadline)
                        .foregroundStyle(.secondary)
                    Text(restaurant.nextAvailableSummary.isEmpty ? "Live availability on demand" : restaurant.nextAvailableSummary)
                        .font(.footnote)
                        .foregroundStyle(SoframTheme.primary)
                }
                .padding(.vertical, 4)
            }
            .navigationTitle("Saved")
        }
    }
}
