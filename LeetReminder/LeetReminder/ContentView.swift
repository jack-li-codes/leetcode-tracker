import SwiftUI

struct ContentView: View {
    @StateObject private var viewModel: ReminderDashboardViewModel
    @Environment(\.scenePhase) private var scenePhase

    init(
        snapshotStore: SnapshotStoring = SnapshotStore(),
        notificationScheduler: NotificationScheduling = LocalNotificationScheduler()
    ) {
        _viewModel = StateObject(
            wrappedValue: ReminderDashboardViewModel(
                snapshotStore: snapshotStore,
                notificationScheduler: notificationScheduler
            )
        )
    }

    var body: some View {
        NavigationStack {
            List {
                Section {
                    HStack(spacing: 12) {
                        CountTile(title: "Due today", value: viewModel.counts.dueToday)
                        CountTile(title: "Overdue", value: viewModel.counts.overdue)
                        CountTile(title: "Upcoming", value: viewModel.counts.upcoming)
                    }
                    .listRowInsets(EdgeInsets(top: 12, leading: 16, bottom: 12, trailing: 16))
                }

                Section("Sync") {
                    TextField("Base URL", text: $viewModel.baseURLString)
                        .textInputAutocapitalization(.never)
                        .keyboardType(.URL)
                        .autocorrectionDisabled()

                    SecureField("Bearer token", text: $viewModel.bearerToken)
                        .textInputAutocapitalization(.never)
                        .autocorrectionDisabled()

                    Button("Sync Now") {
                        Task {
                            await viewModel.syncNow()
                        }
                    }
                    .disabled(viewModel.isSyncing)

                    if let syncStatus = viewModel.syncStatus {
                        Text(syncStatus)
                            .font(.footnote)
                            .foregroundStyle(.secondary)
                    }
                }

                Section("Reminder") {
                    DatePicker(
                        "Daily reminder",
                        selection: $viewModel.reminderTime,
                        displayedComponents: .hourAndMinute
                    )

                    Toggle("Notifications enabled", isOn: $viewModel.notificationsEnabled)

                    if let scheduledMessage = viewModel.scheduledMessage {
                        Text(scheduledMessage)
                            .font(.footnote)
                            .foregroundStyle(.secondary)
                    }
                }

                Section("Ready for review") {
                    if viewModel.readyItems.isEmpty {
                        Text("Nothing is ready right now.")
                            .foregroundStyle(.secondary)
                    } else {
                        ForEach(viewModel.readyItems) { item in
                            ProblemRow(item: item)
                        }
                    }
                }

                Section("Upcoming") {
                    ForEach(viewModel.upcomingItems) { item in
                        ProblemRow(item: item)
                    }
                }
            }
            .toolbar {
                #if DEBUG
                Button("Load Mock") {
                    viewModel.loadMockSnapshot()
                }
                #endif
            }
            .task {
                await viewModel.load()
            }
            .onChange(of: scenePhase) { _, phase in
                guard phase == .active else { return }
                Task {
                    await viewModel.appDidBecomeActive()
                }
            }
        }
    }
}

private struct CountTile: View {
    let title: String
    let value: Int

    var body: some View {
        VStack(alignment: .leading, spacing: 8) {
            Text("\(value)")
                .font(.system(.title, design: .rounded).weight(.semibold))
            Text(title)
                .font(.caption)
                .foregroundStyle(.secondary)
                .lineLimit(2)
        }
        .frame(maxWidth: .infinity, alignment: .leading)
        .padding(12)
        .background(Color(.secondarySystemGroupedBackground))
        .clipShape(RoundedRectangle(cornerRadius: 8, style: .continuous))
    }
}

private struct ProblemRow: View {
    let item: ReviewItem

    var body: some View {
        VStack(alignment: .leading, spacing: 4) {
            Text("#\(item.id) \(item.title)")
                .font(.headline)
            HStack {
                Text(item.due.displayString)
            }
            .font(.subheadline)
            .foregroundStyle(.secondary)
        }
        .padding(.vertical, 4)
    }
}

struct ContentView_Previews: PreviewProvider {
    static var previews: some View {
        ContentView(
            snapshotStore: PreviewSnapshotStore(),
            notificationScheduler: NoopNotificationScheduler()
        )
    }
}
