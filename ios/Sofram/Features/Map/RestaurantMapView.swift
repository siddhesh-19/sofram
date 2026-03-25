import MapKit
import SwiftUI

struct RestaurantMapView: View {
    @EnvironmentObject private var session: SessionStore
    @State private var position = MapCameraPosition.region(
        MKCoordinateRegion(
            center: CLLocationCoordinate2D(latitude: 51.509865, longitude: -0.118092),
            span: MKCoordinateSpan(latitudeDelta: 0.08, longitudeDelta: 0.08)
        )
    )

    var body: some View {
        NavigationStack {
            Map(position: $position) {
                ForEach(session.restaurants) { restaurant in
                    if let location = restaurant.location {
                        Marker(restaurant.name, coordinate: CLLocationCoordinate2D(latitude: location.latitude, longitude: location.longitude))
                            .tint(SoframTheme.primary)
                    }
                }
            }
            .overlay(alignment: .bottom) {
                ScrollView(.horizontal, showsIndicators: false) {
                    HStack {
                        ForEach(session.restaurants.prefix(8)) { restaurant in
                            VStack(alignment: .leading, spacing: 4) {
                                Text(restaurant.name).font(.headline)
                                Text(restaurant.location?.neighborhood ?? restaurant.location?.city ?? "")
                                    .font(.caption)
                                    .foregroundStyle(.secondary)
                            }
                            .padding(12)
                            .background(.thinMaterial)
                            .clipShape(RoundedRectangle(cornerRadius: 18, style: .continuous))
                        }
                    }
                    .padding()
                }
            }
            .navigationTitle("Map")
        }
    }
}
