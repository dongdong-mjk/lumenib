import StoreKit
import UIKit

// 멤버십 결제 (StoreKit 2, 12/8). 서버 기록·영수증 검증 없이 기기에서만 판단해요.
// 웹 → 앱: lumenibStore.postMessage({ action: 'load' | 'buy' | 'restore' | 'manage' | 'status', id })
// 앱 → 웹: window.lumenibStore({ products, status, event })
//   products: { [id]: { price: '₩25,900', perMonth: '₩2,158', period: 'year' | 'month', name } }
//   status: { active, plan: 'yearly' | 'monthly' | '', id, expires: ms, willRenew }
//   event: purchased · cancelled · pending · failed · restored · restoreFailed · loadFailed
@MainActor
final class Membership {
    static let monthly = "io.github.dongdongmjk.lumenib.membership.monthly"
    static let yearly = "io.github.dongdongmjk.lumenib.membership.yearly"
    static let ids = [yearly, monthly]

    private var products: [String: Product] = [:]
    private var updates: Task<Void, Never>?
    private let send: (String) -> Void
    weak var scene: UIWindowScene?

    init(send: @escaping (String) -> Void) {
        self.send = send
        // 다른 기기에서 산 것 · 갱신 · 해지 · 환불 · 결제 승인(가족 승인 등)이 여기로 와요
        updates = Task { [weak self] in
            for await r in Transaction.updates {
                if case .verified(let t) = r { await t.finish() }
                await self?.pushStatus(event: nil)
            }
        }
        // 해지 · 자동 갱신 끔 · 플랜 바꾸기는 거래(Transaction)가 새로 안 생겨서 위로는 안 와요 → 구독 상태 소식도 들어요 (12/8 민정님: 한참 뒤에야 바뀜)
        statusUpdates = Task { [weak self] in
            for await _ in Product.SubscriptionInfo.Status.updates { await self?.pushStatus(event: nil) }
        }
        // 앱으로 돌아올 때마다 (설정 앱 · App Store에서 바꾸고 돌아온 경우) 다시 읽어요
        foreground = NotificationCenter.default.addObserver(forName: UIApplication.willEnterForegroundNotification, object: nil, queue: .main) { [weak self] _ in
            Task { @MainActor in await self?.pushStatus(event: nil) }
        }
    }
    private var statusUpdates: Task<Void, Never>?
    private var foreground: NSObjectProtocol?
    deinit { updates?.cancel(); statusUpdates?.cancel(); if let foreground { NotificationCenter.default.removeObserver(foreground) } }

    func handle(_ body: [String: Any]) {
        let action = body["action"] as? String ?? ""
        Task {
            switch action {
            case "load": await load()
            case "buy": await buy(body["id"] as? String ?? "")
            case "restore": await restore()
            case "manage": await manage()
            default: await pushStatus(event: nil)
            }
        }
    }

    private func load() async {
        do {
            let list = try await Product.products(for: Self.ids)
            for p in list { products[p.id] = p }
            await pushStatus(event: list.isEmpty ? "loadFailed" : nil)
        } catch {
            await pushStatus(event: "loadFailed")
        }
    }

    private func buy(_ id: String) async {
        if products[id] == nil { await load() }
        guard let p = products[id] else { await pushStatus(event: "failed"); return }
        do {
            let r: Product.PurchaseResult
            if let scene { r = try await p.purchase(confirmIn: scene) } else { r = try await p.purchase() }
            switch r {
            case .success(let v):
                if case .verified(let t) = v { await t.finish(); await pushStatus(event: "purchased") }
                else { await pushStatus(event: "failed") }
            case .userCancelled: await pushStatus(event: "cancelled")
            case .pending: await pushStatus(event: "pending")
            @unknown default: await pushStatus(event: "failed")
            }
        } catch {
            await pushStatus(event: "failed")
        }
    }

    private func restore() async {
        do {
            try await AppStore.sync()
            await pushStatus(event: "restored")
        } catch {
            // 사용자가 Apple 계정 로그인 창을 닫아도 여기로 와요
            await pushStatus(event: "restoreFailed")
        }
    }

    private func manage() async {
        guard let scene else { return }
        do { try await AppStore.showManageSubscriptions(in: scene) } catch {}
        await pushStatus(event: nil)
        // 구독 관리 창에서 바꾼 내용이 Apple 쪽에 반영되기까지 몇 초 걸려서, 조금 뒤에 두 번 더 읽어요
        for s in [3, 10] { try? await Task.sleep(for: .seconds(s)); await pushStatus(event: nil) }
    }

    // 지금 쓸 수 있는 구독 (currentEntitlements = 만료·환불 안 된 것만)
    private func pushStatus(event: String?) async {
        var best: Transaction?
        for await r in Transaction.currentEntitlements {
            guard case .verified(let t) = r, t.productType == .autoRenewable, t.revocationDate == nil, Self.ids.contains(t.productID) else { continue }
            if let e = t.expirationDate, e < Date() { continue }
            if best == nil || (t.expirationDate ?? .distantFuture) > (best!.expirationDate ?? .distantFuture) { best = t }
        }
        var status: [String: Any] = ["active": best != nil, "plan": "", "id": "", "expires": 0, "willRenew": false]
        if let t = best {
            status["plan"] = t.productID == Self.yearly ? "yearly" : "monthly"
            status["id"] = t.productID
            status["expires"] = Int(((t.expirationDate ?? Date()).timeIntervalSince1970 * 1000).rounded())
            var renew = true
            var prod = products[t.productID]
            if prod == nil { prod = try? await Product.products(for: [t.productID]).first }
            let states = (try? await prod?.subscription?.status) ?? []
            for st in states {
                guard case .verified(let tt) = st.transaction, tt.originalID == t.originalID, case .verified(let info) = st.renewalInfo else { continue }
                renew = info.willAutoRenew
            }
            status["willRenew"] = renew
        }
        var prods: [String: Any] = [:]
        for (id, p) in products {
            let yearly = p.subscription?.subscriptionPeriod.unit == .year
            var d: [String: Any] = ["price": p.displayPrice, "period": yearly ? "year" : "month", "name": p.displayName]
            if yearly {
                let m = (p.price / 12 as NSDecimalNumber).rounding(accordingToBehavior: NSDecimalNumberHandler(roundingMode: .plain, scale: 0, raiseOnExactness: false, raiseOnOverflow: false, raiseOnUnderflow: false, raiseOnDivideByZero: false))
                d["perMonth"] = (m as Decimal).formatted(p.priceFormatStyle)
            }
            prods[id] = d
        }
        var msg: [String: Any] = ["status": status, "products": prods]
        // 어느 나라 스토어 가격인지 (12/8 민정님: 한국 가격인데 달러로 나옴 → 베타 점검 줄에 보여 줘요)
        var store: [String: Any] = [:]
        if let sf = await Storefront.current { store["country"] = sf.countryCode }
        if let p = products.values.first { store["currency"] = p.priceFormatStyle.currencyCode }
        if !store.isEmpty { msg["store"] = store }
        if let event { msg["event"] = event }
        guard let data = try? JSONSerialization.data(withJSONObject: msg), let s = String(data: data, encoding: .utf8) else { return }
        send("window.lumenibStore && window.lumenibStore(\(s))")
    }
}
