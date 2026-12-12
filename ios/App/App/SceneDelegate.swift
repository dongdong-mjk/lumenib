import UIKit
import WebKit
import Capacitor
import AuthenticationServices
import CryptoKit
import PhotosUI

class SceneDelegate: UIResponder, UIWindowSceneDelegate {
    var window: UIWindow?

    func scene(_ scene: UIScene, willConnectTo session: UISceneSession, options connectionOptions: UIScene.ConnectionOptions) {
        guard let windowScene = scene as? UIWindowScene else { return }
        // iPadOS 26부터는 '전체 화면 전용'(UIRequiresFullScreen)을 무시하고 창 크기를 줄일 수 있어요.
        // 막을 수는 없어서, 레이아웃이 깨지지 않는 최소 크기를 정해 그보다 작게는 못 줄이게 해요 (가장 작은 iPad mini 가로 1133×744 안쪽, 58~)
        windowScene.sizeRestrictions?.minimumSize = CGSize(width: 1024, height: 700)

        window = InkWindow(windowScene: windowScene)
        window?.rootViewController = PencilBridgeViewController()
        window?.makeKeyAndVisible()

        SceneDelegateProxy.shared.scene(scene, willConnectTo: session, options: connectionOptions)
    }

    func scene(_ scene: UIScene, openURLContexts URLContexts: Set<UIOpenURLContext>) {
        SceneDelegateProxy.shared.scene(scene, openURLContexts: URLContexts)
    }

    func scene(_ scene: UIScene, continue userActivity: NSUserActivity) {
        SceneDelegateProxy.shared.scene(scene, continue: userActivity)
    }
}

/// 웹앱 화면 + 애플펜슬 더블탭(2세대·Pro)·스퀴즈(Pro).
/// iPad 설정 > Apple Pencil 에서 고른 동작(지우개로 전환, 이전 도구, 색상 팔레트 등)을 웹앱에 넘겨 그대로 따라 한다.
/// 웹 쪽 함수는 js/app.js 의 window.lumenibPencil(kind, action).
class PencilBridgeViewController: CAPBridgeViewController, UIPencilInteractionDelegate, WKScriptMessageHandler {

    // 툴바가 화면 맨 위(제목줄)에 있어서, 위쪽 가장자리의 시스템 동작(알림 센터·메뉴 막대 내리기)이
    // 손가락 터치를 먼저 가져가지 않게 해요. 시스템 동작은 한 번 더 끌어내리면 그대로 쓸 수 있어요.
    override var preferredScreenEdgesDeferringSystemGestures: UIRectEdge { [.top] }


    override func viewDidAppear(_ animated: Bool) {
        super.viewDidAppear(animated)
        setNeedsUpdateOfScreenEdgesDeferringSystemGestures()
    }

    // 창 모드(iPadOS 26)에선 왼쪽 위에 창 단추(빨강·노랑·초록)가 생겨요. 그 자리만큼 웹 위 줄의 왼쪽 단추를 밀도록
    // 폭을 웹에 --win-left 로 알려요 (59~)
    private var winLeft: CGFloat = -1
    override func viewDidLayoutSubviews() {
        super.viewDidLayoutSubviews()
        updateWindowControlsInset()
    }
    override func viewSafeAreaInsetsDidChange() {
        super.viewSafeAreaInsetsDidChange()
        updateWindowControlsInset()
    }
    private func updateWindowControlsInset() {
        guard #available(iOS 26.0, *) else { return }
        // 60에서 '창이 화면과 같은 크기면 0'으로 막았더니 창 모드에서도 0이 돼 다시 겹쳤어요. 그 판단은 빼고,
        // 전체 화면의 작은 값(모서리 자리)은 웹이 30px 미만으로 걸러요 (61)
        let left = max(0, view.edgeInsets(for: .safeArea(cornerAdaptation: .horizontal)).left - view.safeAreaInsets.left)
        guard abs(left - winLeft) > 0.5 else { return }
        winLeft = left
        js("document.documentElement.style.setProperty('--win-left', '\(Int(left.rounded()))px'); window.lumenibWinInset && window.lumenibWinInset()")
    }

    override func viewDidLoad() {
        super.viewDidLoad()
        let pencil = UIPencilInteraction()
        pencil.delegate = self
        view.addInteraction(pencil)
    }

    // 웹에서 window.webkit.messageHandlers.lumenibNative.postMessage({ action: 'openInk' }) 로 네이티브 화면을 열어요.
    // 웹은 이 통로가 있을 때만(=앱 안에서만) "네이티브 필기" 버튼을 보여 줘요.
    override func capacitorDidLoad() {
        super.capacitorDidLoad()
        webView?.configuration.userContentController.add(self, name: "lumenibNative")
        // 글씨 판 통로: 이게 있으면 웹은 다 쓴 글씨를 직접 그리지 않고 앱에 맡겨요 (11/24)
        webView?.configuration.userContentController.add(self, name: "lumenibCanvas")
        // 인용 끌 때 같이 가는 글씨를 앱이 옮길 수 있다는 표시 (웹은 이 통로가 있으면 noteCarry를 보내요, 11/25)
        webView?.configuration.userContentController.add(self, name: "lumenibCarry")
        webView?.configuration.userContentController.add(self, name: "lumenibSelXform") // 올가미로 옮길 때 고른 글씨를 앱 판 안에서 같이 (12/7)
        webView?.configuration.userContentController.add(self, name: "lumenibLasso") // 올가미 메뉴·색 창을 앱이 글씨 위에 그려요 (12/7)
        // 두 손가락 확대 동안 종이 칸(웹 화면 포함)을 앱이 직접 키워요. 웹은 이 통로가 있으면 스스로 키우지 않아요 (11/25)
        webView?.configuration.userContentController.add(self, name: "lumenibPinch")
        // Apple로 로그인: 이 통로가 있으면 웹이 Apple 버튼을 보여 주고, 누르면 iPad 기본 Apple 로그인 창을 띄워요 (11/26)
        webView?.configuration.userContentController.add(self, name: "lumenibApple")
        // 구글 로그인: 구글은 앱 안 웹화면 로그인을 막아서, 시스템 로그인 창(ASWebAuthenticationSession)으로 열어요 (11/26)
        webView?.configuration.userContentController.add(self, name: "lumenibOAuth")
        // 카메라 권한 문구가 들어간 빌드라는 표시 (웹은 이게 있을 때만 "사진 찍기"를 보여 줘요, 11/26)
        webView?.configuration.userContentController.add(self, name: "lumenibCamera")
        // 문의하기 (12/8): mailto 를 앱이 열고, 메일 앱이 없으면 웹에 알려 줘요 (웹이 주소를 복사해요)
        webView?.configuration.userContentController.add(self, name: "lumenibMail")
        // 위 탭 바·설정 버튼을 앱이 그려요 (iPad 기본 유리 모양). 웹은 이 통로가 있으면 자기 탭 바를 숨겨요 (11/26)
        webView?.configuration.userContentController.add(self, name: "lumenibTopBar")
        webView?.configuration.userContentController.add(self, name: "lumenibTopIcons") // 노트 쓰기 · 검색 버튼도 앱이 그려요 (47~)
        webView?.configuration.userContentController.add(self, name: "lumenibGlass") // 노트 쓰기 · 본문 고르기 위 버튼(뒤로 · 사이드바 · 완료 · 〈 홈)도 유리로 (48~)
        webView?.configuration.userContentController.add(self, name: "lumenibSearchField") // 검색 줄 글자 칸도 앱이 (49~)
        webView?.configuration.userContentController.add(self, name: "lumenibMenu") // 웹 단추에 iPad 기본 메뉴 · 사진 고르기도 iPad 기본 창 (50~)
        webView?.configuration.userContentController.add(self, name: "lumenibMenuButton") // 메뉴 단추 자체를 앱이 그려요 (55~)
        webView?.configuration.userContentController.add(self, name: "lumenibStore") // 멤버십 결제 (StoreKit 2, 121~): 웹은 이 통로가 있을 때만 가입 단추를 보여요
        // 설정 화면에 보이는 버전: 앱이 실제 버전·빌드 번호를 알려줘요 (예전엔 웹에 1.0 (40)으로 고정, 56~)
        let ver = (Bundle.main.infoDictionary?["CFBundleShortVersionString"] as? String ?? "1.0") + " (" + (Bundle.main.infoDictionary?["CFBundleVersion"] as? String ?? "") + ")"
        // 문의 메일에 넣을 기기 · iPadOS 버전 (12/8): 예) iPad13,1 · iPadOS 18.6
        var sysInfo = utsname(); uname(&sysInfo)
        let model = withUnsafePointer(to: &sysInfo.machine) { $0.withMemoryRebound(to: CChar.self, capacity: 1) { String(cString: $0) } }
        let device = (model.hasPrefix("x86") || model.hasPrefix("arm64") ? (ProcessInfo.processInfo.environment["SIMULATOR_MODEL_IDENTIFIER"] ?? model) : model) + " · iPadOS " + UIDevice.current.systemVersion
        webView?.configuration.userContentController.addUserScript(WKUserScript(source: "window.__lumenibVersion = '\(ver)'; window.__lumenibDevice = '\(device)'; window.__lumenibDim = true; window.__lumenibCtl = true; window.__lumenibSheet = true; window.__lumenibUI2 = true; window.__lumenibCatPop = true; window.__lumenibCtxMenu = true; window.__lumenibCatManage = true; window.__lumenibBarSnap = true; window.__lumenibPinch2 = true;", injectionTime: .atDocumentStart, forMainFrameOnly: true))
        // 성경 명조 (12/8, 124~): 앱에 들어 있는 글꼴 파일을 웹 글꼴로 바로 넣어요. 처음 설치한 날·인터넷이 느릴 때도 기다림 없이 명조
        // (앱 웹뷰는 서비스 워커가 없어 사이트 글꼴을 기기에 오래 못 둬요). 웹 CSS의 같은 이름 글꼴보다 나중에 넣은 이것이 쓰여요
        if let url = Bundle.main.url(forResource: "NotoSerifKR-Lumenib", withExtension: "woff2", subdirectory: "public/fonts/noto-serif-kr"),
           let data = try? Data(contentsOf: url) {
            let src = "(function(){try{if(window.__lumenibSerif||!document.fonts)return;var b=atob('" + data.base64EncodedString() + "'),u=new Uint8Array(b.length);for(var i=0;i<b.length;i++)u[i]=b.charCodeAt(i);var f=new FontFace('Noto Serif KR',u.buffer,{weight:'400',style:'normal',display:'block'});document.fonts.add(f);window.__lumenibSerif=f;}catch(e){}})();"
            webView?.configuration.userContentController.addUserScript(WKUserScript(source: src, injectionTime: .atDocumentStart, forMainFrameOnly: true))
            webView?.evaluateJavaScript(src, completionHandler: nil) // 이미 열리기 시작한 첫 화면에도
        }
        webView?.evaluateJavaScript("window.__lumenibVersion = '\(ver)'; window.__lumenibDevice = '\(device)'; window.__lumenibDim = true; window.__lumenibCtl = true; window.__lumenibSheet = true; window.__lumenibUI2 = true; window.__lumenibCatPop = true; window.__lumenibCtxMenu = true; window.__lumenibCatManage = true; window.__lumenibBarSnap = true; window.__lumenibPinch2 = true;", completionHandler: nil)
        if let web = webView {
            topBar.frame = web.bounds
            topBar.autoresizingMask = [.flexibleWidth, .flexibleHeight]
            topBar.onCtl = { [weak self] act, val in
                let id = act.hasPrefix("ctl:") ? String(act.dropFirst(4)) : act
                self?.js("window.lumenibCtl && window.lumenibCtl('\(id)', \(val))")
            }
            topBar.onSheet = { [weak self] b in self?.presentActionSheet(b) }
            topBar.hostVC = self
            topBar.webView = webView
            topBar.onDimTap = { [weak self] in self?.js("window.lumenibDimTap && window.lumenibDimTap()") }
            topBar.onTap = { [weak self] act in self?.js("window.lumenibTopBar && window.lumenibTopBar('\(act)')") }
            topBar.onMenu = { [weak self] id in self?.menuPicked(id) }
            topBar.snapSource = web
            topBar.onMenuShown = { [weak self] act, open in self?.js("window.lumenibMenuShown && window.lumenibMenuShown('\(act)', \(open))") }
            topBar.onSearch = { [weak self] text, submit in
                guard let data = try? JSONSerialization.data(withJSONObject: [text]), let arr = String(data: data, encoding: .utf8) else { return }
                self?.js("window.lumenibSearchInput && window.lumenibSearchInput(\(arr)[0], \(submit))")
            }
            web.addSubview(topBar)
        }
        applyTheme(UserDefaults.standard.string(forKey: "themeMode") ?? "system") // 예전 "theme"(다크 기본) 값은 안 써요 (11/26)
        setupInk()
        // 앱처럼: 화면 전체가 끌리거나 튕기지 않게 (노트 종이 안의 스크롤은 그대로 돼요)
        // (isScrollEnabled = false 는 쓰면 안 돼요: 웹 안 스크롤 영역(노트 종이·성경 목록)과 확대까지 같이 멈춰요)
        webView?.scrollView.bounces = false
        webView?.scrollView.alwaysBounceVertical = false
    }

    let topBar = NativeTopBar()

    // MARK: 노트 글씨 판 (다 쓴 글씨도 앱이 그려요, 11/24)
    private let noteInk = NoteInkView()
    private var noteInkOn = false
    /// 웹 종이 스크롤(화면 좌표 area)과 같은 자리의 스크롤 뷰를 찾아 글씨 판을 붙여요. 종이와 같이 스크롤돼요
    private var noteArea: CGRect = .zero
    private let pinchHost: UIView = { let v = UIView(); v.clipsToBounds = true; v.isUserInteractionEnabled = false; v.backgroundColor = .clear; return v }()
    private var pinchLifted = false
    // 확대하는 동안: 종이 칸을 사진 한 장으로 찍어(글씨 포함) 그 사진만 앱이 움직여요.
    // 웹 종이와 앱 글씨를 따로 움직이면 웹 화면이 한두 번 늦게 바뀌어 글씨가 딱 맞게 따라오지 않았어요 (11/24)
    private let pinchContent: UIView = { let v = UIView(); v.layer.anchorPoint = .zero; v.isUserInteractionEnabled = false; return v }()
    private var pinchSnap: UIView?
    private var pinchOff: CGPoint = .zero
    private var paperBg: UIColor = .white
    // 인용구를 끄는 동안에도 종이 스크롤 안 글씨 판이 안 보였어요(32에서도). 확대 때처럼 끄는 동안만 웹 위에 띄워 두고,
    // 끌면서 종이가 저절로 스크롤되면 글씨 판도 같이 옮겨요 (11/25)
    private var dragLand: DispatchWorkItem?
    private var dragOffObs: NSKeyValueObservation?
    private func liftForDrag() {
        dragLand?.cancel(); dragLand = nil
        guard !pinchLifted else { return }
        liftNoteInkForPinch(snapshot: false)
        guard pinchLifted, let sv = landScroll else { return }
        dragOffObs = sv.observe(\.contentOffset, options: [.new]) { [weak self] sv, _ in
            guard let self, self.pinchLifted, self.noteInk.superview === self.pinchContent else { return }
            CATransaction.begin(); CATransaction.setDisableActions(true)
            self.noteInk.frame.origin = CGPoint(x: -sv.contentOffset.x, y: -sv.contentOffset.y)
            CATransaction.commit()
        }
    }
    private func landAfterDrag() {
        dragLand?.cancel()
        guard pinchLifted else { return }
        // 놓은 뒤 웹이 다시 그린 화면이 올라올 때까지 아주 잠깐 띄운 채로 두었다가 붙여요
        let w = DispatchWorkItem { [weak self] in self?.dragOffObs = nil; self?.landNoteInk() }
        dragLand = w
        DispatchQueue.main.asyncAfter(deadline: .now() + 0.15, execute: w)
    }
    private func liftNoteInkForPinch(snapshot: Bool = true) {
        guard !pinchLifted, let web = webView, let sv = noteInk.superview as? UIScrollView else { return }
        landScroll = sv
        let f = sv.convert(sv.bounds, to: web)
        pinchOff = sv.contentOffset
        CATransaction.begin(); CATransaction.setDisableActions(true)
        pinchHost.frame = f
        pinchHost.backgroundColor = .clear
        if pinchHost.superview !== web { web.addSubview(pinchHost) }
        web.bringSubviewToFront(pinchHost)
        pinchHost.isHidden = false // 글씨 판을 옮기는 같은 순간에 보이게 (한 번 글씨가 다 사라져 보이던 것)
        if pinchContent.superview !== pinchHost { pinchHost.addSubview(pinchContent) }
        pinchContent.layer.transform = CATransform3DIdentity
        pinchContent.frame = pinchHost.bounds
        // 글씨 판을 띄워서 같이 움직이게 (사진 밖으로 새로 드러나는 장의 글씨용)
        let size = noteInk.frame.size
        noteInk.removeFromSuperview()
        pinchContent.addSubview(noteInk)
        noteInk.frame = CGRect(origin: CGPoint(x: -pinchOff.x, y: -pinchOff.y), size: size)
        // 지금 보이는 종이(장) 부분만 사진으로 찍어 글씨 판 위에 얹어요. 패널 테두리·모서리는 안 찍어서 그대로 있어요 (11/25)
        // 글씨 판을 종이 스크롤에서 뺀 다음에 찍어서 사진엔 웹 종이만 담기고, 글씨는 사진 위 글씨 판이 보여 줘요
        // (29: 사진을 찍은 뒤 글씨 판을 숨겼더니 사진에 글씨가 안 담겨 확대 중 글씨가 사라졌어요)
        pinchSnap?.removeFromSuperview(); pinchSnap = nil
        let vis = sv.bounds.intersection(noteInk.pagesBox)
        // snapshotView는 고정된 사진이 아니라 웹 화면을 실시간으로 비추는 거울이었어요. 웹이 따로 확대한 것까지 비쳐 인용구가 덜 따라왔어요 (11/25).
        // 지금 화면을 진짜 그림(비트맵)으로 한 번 그려 써요
        if snapshot, !vis.isNull, vis.width > 1, vis.height > 1 {
            // 글씨 판을 뺀 지금 모습을 화면에 먼저 반영한 뒤(afterScreenUpdates: true) 그려요.
            // false면 직전 화면(글씨 판이 아직 종이 안에 있던)을 찍어, 사진 속 글씨 + 띄운 글씨 판이 겹쳐 형광펜이 진해졌어요 (11/25 영상)
            CATransaction.commit(); CATransaction.flush()
            CATransaction.begin(); CATransaction.setDisableActions(true)
            let fmt = UIGraphicsImageRendererFormat.preferred()
            fmt.opaque = false
            let img = UIGraphicsImageRenderer(size: vis.size, format: fmt).image { _ in
                sv.drawHierarchy(in: CGRect(x: sv.bounds.minX - vis.minX, y: sv.bounds.minY - vis.minY, width: sv.bounds.width, height: sv.bounds.height), afterScreenUpdates: true)
            }
            let iv = UIImageView(image: img)
            iv.frame = vis.offsetBy(dx: -pinchOff.x, dy: -pinchOff.y) // 사진 자리 (pinchHost 좌표)
            pinchContent.insertSubview(iv, belowSubview: noteInk); pinchSnap = iv
        }
        pinchHost.isHidden = false
        CATransaction.commit()
        pinchLifted = true
    }
    /// t: [기준x, 기준y, 이동x, 이동y, 배율] (종이 스크롤 안쪽 좌표)
    private func pinchMove(_ t: [Double]) {
        guard t.count == 5 else { return }
        let ox = CGFloat(t[0]) - pinchOff.x, oy = CGFloat(t[1]) - pinchOff.y, z = CGFloat(t[4])
        let m = CGAffineTransform(translationX: ox + CGFloat(t[2]), y: oy + CGFloat(t[3])).scaledBy(x: z, y: z).translatedBy(x: -ox, y: -oy)
        CATransaction.begin(); CATransaction.setDisableActions(true)
        pinchContent.layer.transform = CATransform3DMakeAffineTransform(m)
        CATransaction.commit()
    }
    private func dropPinchSnap() {
        pinchSnap?.removeFromSuperview(); pinchSnap = nil
        pinchContent.layer.transform = CATransform3DIdentity
    }
    private func landNoteInk() {
        guard pinchLifted else { return }
        pinchLifted = false
        dropPinchSnap()
        attachNoteInk(area: noteArea.isEmpty ? inkConfig.area : noteArea)
        pinchHost.isHidden = true
    }
    /// 확대할 때 사진이 줄어 드러나는 칸을 종이 칸 배경색으로 채워요
    private func readPaperBg() {
        webView?.evaluateJavaScript("(()=>{const e=document.querySelector('.right-panel.note')||document.body;return getComputedStyle(e).backgroundColor})()") { [weak self] r, _ in
            guard let s = r as? String else { return }
            let n = s.components(separatedBy: CharacterSet(charactersIn: "0123456789.").inverted).compactMap { Double($0) }
            guard n.count >= 3 else { return }
            let a = n.count >= 4 ? n[3] : 1
            if a < 0.5 { return }
            self?.paperBg = UIColor(red: n[0] / 255, green: n[1] / 255, blue: n[2] / 255, alpha: 1)
        }
    }
    /// 웹킷은 종이 스크롤의 층 목록을 통째로 새로 끼울 때가 있어요(확대·인용 끌기처럼 웹 층이 새로 생길 때).
    /// 그때 앱 글씨 판 층이 목록에서 빠져 글씨가 안 보였어요 (11/25). 빠지는 그 순간 바로 다시 끼워요
    private var inkLayerObs: NSKeyValueObservation?
    private weak var inkLayerHost: UIScrollView?
    private func watchInkLayer(_ sv: UIScrollView) {
        if inkLayerHost === sv, inkLayerObs != nil { return }
        inkLayerHost = sv
        inkLayerObs = sv.layer.observe(\.sublayers, options: []) { [weak self] _, _ in
            guard let self, self.noteInkOn, !self.pinchLifted, let host = self.inkLayerHost, self.noteInk.superview === host else { return }
            if self.noteInk.layer.superlayer !== host.layer || host.layer.sublayers?.last !== self.noteInk.layer {
                DispatchQueue.main.async { [weak self] in self?.reinsertInk() } // 웹킷이 바꾸는 도중엔 건드리지 않고 바로 다음에
                self.reinsertInk()
            }
        }
    }
    private func reinsertInk() {
        guard let host = inkLayerHost, noteInk.superview === host, !pinchLifted else { return }
        if noteInk.layer.superlayer === host.layer && host.layer.sublayers?.last === noteInk.layer { return }
        CATransaction.begin(); CATransaction.setDisableActions(true)
        if noteInk.layer.superlayer !== host.layer { noteInk.removeFromSuperview(); host.addSubview(noteInk) }
        else { host.bringSubviewToFront(noteInk) }
        CATransaction.commit()
    }
    private func attachNoteInk(area: CGRect) {
        guard let web = webView, !area.isEmpty else { return }
        noteArea = area
        var best: UIScrollView?
        func walk(_ v: UIView) {
            if let sv = v as? UIScrollView, sv !== web.scrollView, best == nil {
                let f = sv.convert(sv.bounds, to: web)
                if abs(f.minX - area.minX) < 24 && abs(f.minY - area.minY) < 24 && abs(f.width - area.width) < 48 && abs(f.height - area.height) < 48 { best = sv }
            }
            if best == nil { v.subviews.forEach(walk) }
        }
        walk(web.scrollView)
        guard let sv = best else { return }
        if noteInk.superview !== sv || noteInk.layer.superlayer !== sv.layer { noteInk.removeFromSuperview(); sv.addSubview(noteInk) }
        watchInkLayer(sv)
        let size = CGSize(width: max(sv.contentSize.width, sv.bounds.width) + 2000, height: max(sv.contentSize.height, sv.bounds.height) + 4000)
        noteInk.frame = CGRect(origin: .zero, size: size)
        sv.bringSubviewToFront(noteInk)
        noteInkOn = true
        // 판을 붙이기 전에 받은 버튼 자리도 바로 비워요 (노트를 막 열었을 때 버튼 위로 글씨가 겹쳐 보이던 것)
        applyUIHoles()
    }
    /// 종이 위 버튼·아이콘 자리를 글씨 판에서 비워요. 새 웹은 모양(ui2, 판 좌표)으로, 예전 웹은 화면 좌표 상자(ui)로 보내요
    private func applyUIHoles() {
        guard noteInk.superview != nil, let web = webView else { return }
        if let u2 = inkConfig.ui2 { noteInk.setUIShapes(u2) }
        else { noteInk.setUIHoles(inkConfig.ui.map { (noteInk.convert($0.0, from: web), $0.1) }) }
    }
    // 손을 뗀 뒤: 웹이 새 배율로 종이를 다시 깔고 스크롤 자리를 옮기는 건 웹 화면이 실제로 바뀌는 순간(조금 뒤)에 보여요.
    // 앱이 먼저 바꾸면 한 번 깜빡이고, 축소 땐 글씨가 종이 밖에 잠깐 보였어요 (11/24).
    // 그래서 그 사이 온 소식은 모아 두었다가, 종이 스크롤의 크기·자리가 실제로 바뀌는 그 순간에 한꺼번에 반영해요
    private var landing = false
    private var landQueue: [[String: Any]] = []
    private var landObs: [NSKeyValueObservation] = []
    private var landTimer: DispatchWorkItem?
    private weak var landScroll: UIScrollView?
    private weak var zoomingSV: UIScrollView?
    private var inkPinchSV2 = false // 글씨 판만 따로 줄이는 중 (웹이 종이를 줄일 때)
    private func beginLanding() {
        landing = true; landQueue = []
        landObs = []
        if let sv = landScroll {
            landObs = [sv.observe(\.contentSize, options: [.new, .old]) { [weak self] _, c in if c.newValue != c.oldValue { self?.finishLanding() } },
                       sv.observe(\.contentOffset, options: [.new, .old]) { [weak self] _, c in if c.newValue != c.oldValue { self?.finishLanding() } }]
        }
        landTimer?.cancel()
        let w = DispatchWorkItem { [weak self] in self?.finishLanding() } // 배율이 그대로라 바뀔 게 없을 때
        landTimer = w
        DispatchQueue.main.asyncAfter(deadline: .now() + 0.35, execute: w)
    }
    private func finishLanding() {
        guard landing else { return }
        landing = false
        landTimer?.cancel(); landTimer = nil
        let obs = landObs; landObs = []
        DispatchQueue.main.async { obs.forEach { $0.invalidate() } }
        CATransaction.begin(); CATransaction.setDisableActions(true)
        let q = landQueue; landQueue = []
        // 오므리다 뗀 뒤(웹이 종이를 줄이던 때): 글씨 판 변환은 새 배율 자리(noteLayout)가 올 때 같이 풀어요.
        // 웹 화면이 먼저 바뀌어 여기 왔는데 새 자리가 아직이면, 먼저 풀어 버려 옛 배율 큰 글씨가 몇 화면 보였어요 (12/12 영상)
        if inkPinchSV2 && !q.contains(where: { ($0["action"] as? String) == "noteLayout" }) { noteInk.pinch(nil) } else { noteInk.resetPinch() }
        inkPinchSV2 = false
        zoomingSV?.layer.sublayerTransform = CATransform3DIdentity; zoomingSV = nil
        for m in q { noteCanvasMessage(m) }
        landNoteInk()
        CATransaction.commit()
    }
    // 끄는 인용 상자·손잡이의 웹킷 층 (자리로 찾아요)
    private struct WeakLayer { weak var layer: CALayer? }
    private var carryRects: [CGRect] = []
    private var carryLayers: [WeakLayer] = []
    private var carryTries = 0
    private func findCarryLayers() {
        guard let sv = noteInk.superview as? UIScrollView ?? landScroll ?? inkLayerHost else { return }
        var found: [WeakLayer] = []
        for target in carryRects {
            // 그림자 때문에 층이 상자보다 조금 클 수 있어요: 상자를 품는 것 중 가장 작은 층
            var best: CALayer?, bestArea = CGFloat.infinity
            func walk(_ l: CALayer) {
                if l === noteInk.layer || l === pinchHost.layer { return }
                let r = l.convert(l.bounds, to: sv.layer)
                if r.insetBy(dx: -2, dy: -2).contains(target), r.width < target.width + 90, r.height < target.height + 90, l !== sv.layer {
                    let a = r.width * r.height
                    if a < bestArea { bestArea = a; best = l }
                }
                l.sublayers?.forEach(walk)
            }
            sv.layer.sublayers?.forEach(walk)
            if let b = best { found.append(WeakLayer(layer: b)) }
        }
        if found.count == carryRects.count { carryLayers = found }
    }
    private func noteCanvasMessage(_ b: [String: Any]) {
        let action = b["action"] as? String ?? ""
        if landing && action != "notePinch" && action != "noteClear" {
            landQueue.append(b)
            // 배율이 그대로면(예: 1배에서 더 줄이려 할 때) 종이 크기·스크롤이 안 바뀌어 기다릴 신호가 없어요.
            // 웹은 손 뗀 뒤 한두 화면 갱신 안에 원래 자리로 돌아가니 그만큼만 기다렸다 같이 돌아가요 (종이 밖에 글씨가 잠깐 남던 것, 11/24 영상)
            if action == "noteLayout", let sc = (b["scale"] as? NSNumber)?.doubleValue, abs(CGFloat(sc) - noteInk.scale) < 0.0001 {
                landTimer?.cancel()
                let w = DispatchWorkItem { [weak self] in self?.finishLanding() }
                landTimer = w
                DispatchQueue.main.asyncAfter(deadline: .now() + 0.035, execute: w)
            }
            return
        }
        func rect(_ a: Any?) -> CGRect? {
            guard let a = a as? [Any], a.count >= 4 else { return nil }
            let v = a.map { ($0 as? NSNumber)?.doubleValue ?? 0 }
            return CGRect(x: v[0], y: v[1], width: v[2], height: v[3])
        }
        switch action {
        case "noteLayout":
            CATransaction.begin(); CATransaction.setDisableActions(true)
            if dragOffObs != nil, let area = rect(b["area"]) {
                // 인용을 끄는 중(다른 장으로 넘어가며 장이 늘어날 때 등): 띄운 채로 자리만 맞춰요
                noteArea = area
            } else {
                dropPinchSnap()
                pinchLifted = false
                if let area = rect(b["area"]) { attachNoteInk(area: area) }
                pinchHost.isHidden = true
            }
            CATransaction.commit()
            readPaperBg()
            let pages: [(Int, CGRect)] = (b["pages"] as? [[Any]] ?? []).compactMap { a in
                guard a.count >= 5, let i = (a[0] as? NSNumber)?.intValue, let r = rect(Array(a[1...])) else { return nil }
                return (i, r)
            }
            noteInk.layout(pages: pages, scale: CGFloat((b["scale"] as? NSNumber)?.doubleValue ?? 1))
        case "notePage":
            guard let i = (b["i"] as? NSNumber)?.intValue, let r = rect(b["rect"]) else { return }
            if noteInk.superview == nil, inkConfig.enabled { attachNoteInk(area: inkConfig.area) }
            let ids = (b["ids"] as? [Any] ?? []).compactMap { ($0 as? NSNumber)?.intValue }
            let add = b["add"] as? [String: Any] ?? [:]
            // 방금 뗀 획이 판에 들어오면, 같은 화면 갱신 안에서 임시 획을 지워요 (둘이 겹쳐 잠깐 굵어 보이던 것)
            CATransaction.begin(); CATransaction.setDisableActions(true)
            // 방금 뗀 획이면 쓰는 동안 그린 그림 자체를 판으로 옮겨요 (교체 없음)
            // 새 웹은 판에 넣은 획의 번호(tok: 획 id → 번호)를 같이 보내요. 그 번호의 임시 획만 판으로 옮겨요 (12/6)
            let toks = (b["tok"] as? [String: Any])?.compactMapValues { ($0 as? NSNumber)?.intValue } ?? [:]
            var adopt: CAShapeLayer? = nil
            var tokDone: [CAShapeLayer] = []
            if !toks.isEmpty {
                webTok = true
                for (k, t) in toks {
                    guard let l = inkTok.removeValue(forKey: t) else { continue }
                    if add.count == 1, add[k] != nil, adopt == nil, let got = inkOverlay.take(l) { adopt = got } else { tokDone.append(l) }
                }
            } else if add.count == 1 && inkOverlay.hasPending && !tokWait { // 번호 기다리는 획이 있으면 짐작하지 않아요
                adopt = inkOverlay.takeOldestPending()
            }
            var clip: [Int: [CGRect]] = [:]
            for (k, v) in b["clip"] as? [String: Any] ?? [:] {
                guard let id = Int(k), let arr = v as? [[Any]] else { continue }
                clip[id] = arr.compactMap { a in
                    let n = a.compactMap { ($0 as? NSNumber)?.doubleValue }
                    return n.count == 4 ? CGRect(x: n[0], y: n[1], width: n[2] - n[0], height: n[3] - n[1]) : nil
                }
            }
            noteInk.apply(page: i, ids: ids, add: add, rect: r, scale: CGFloat((b["scale"] as? NSNumber)?.doubleValue ?? 1), clip: clip, adopt: adopt, adoptFrom: inkOverlay)
            if !toks.isEmpty { for l in tokDone { inkOverlay.drop(l) } } // 판이 그 획을 새로 그렸어요
            else if adopt == nil && !add.isEmpty && inkOverlay.hasPending && !tokWait { inkOverlay.handOffOldest() }
            CATransaction.commit()
        case "noteHole":
            if !pinchLifted, noteInkOn, noteInk.window == nil || noteInk.layer.superlayer == nil { attachNoteInk(area: noteArea.isEmpty ? inkConfig.area : noteArea) } // 끄는 동안 종이 스크롤이 바뀌었으면 다시 붙여요
            guard let i = (b["i"] as? NSNumber)?.intValue else { noteInk.hole(page: -1, box: nil); landAfterDrag(); return }
            if noteInkOn { liftForDrag() }
            let n = (b["box"] as? [Any])?.compactMap { ($0 as? NSNumber)?.doubleValue }
            noteInk.hole(page: i, box: n?.count == 4 ? CGRect(x: n![0], y: n![1], width: n![2] - n![0], height: n![3] - n![1]) : nil)
        case "noteCarry":
            let ids = (b["ids"] as? [Any] ?? []).compactMap { ($0 as? NSNumber)?.intValue }
            if let i = (b["i"] as? NSNumber)?.intValue { noteInk.carryBegin(page: i, ids: ids) }
            carryRects = (b["rects"] as? [Any] ?? []).compactMap { rect($0) }
            carryLayers = []; carryTries = 0
        case "noteCarryMove":
            CATransaction.begin(); CATransaction.setDisableActions(true)
            noteInk.carryMove((b["t"] as? [Any])?.compactMap { ($0 as? NSNumber)?.doubleValue } ?? [])
            // 인용 상자·손잡이 층도 같은 순간에 같은 만큼 옮겨요. 웹이 나중에 같은 값을 다시 넣어요 (웹만 기다리면 글씨보다 한두 화면 늦었어요, 11/25)
            if let pd = (b["p"] as? [Any])?.compactMap({ ($0 as? NSNumber)?.doubleValue }), pd.count == 2 {
                if carryLayers.count < carryRects.count, carryTries < 12 { carryTries += 1; findCarryLayers() } // 웹킷이 층을 만든 뒤에 찾혀요
                for l in carryLayers { l.layer?.transform = CATransform3DMakeTranslation(CGFloat(pd[0]), CGFloat(pd[1]), 0) }
            } else { carryRects = []; carryLayers = [] }
            CATransaction.commit()
        case "noteCarryEnd":
            noteInk.carryEnd(); carryRects = []; carryLayers = []
        case "notePinch":
            let t = (b["t"] as? [Any])?.compactMap { ($0 as? NSNumber)?.doubleValue }
            let svMode = (b["sv"] as? NSNumber)?.intValue ?? 0
            if svMode == 2 {
                // 오므리는 동안 (12/12): 웹이 종이를 직접 줄이고(화면에 새로 들어오는 곳도 웹이 그려요), 앱은 글씨 판만 같은 변환으로 줄여요
                if let t = t, t.count == 5 {
                    if landing { finishLanding() }
                    guard let sv = noteInk.superview as? UIScrollView else { return }
                    landScroll = sv; zoomingSV = sv
                    CATransaction.begin(); CATransaction.setDisableActions(true)
                    sv.layer.sublayerTransform = CATransform3DIdentity
                    CATransaction.commit()
                    noteInk.pinch(t); inkPinchSV2 = true
                } else { beginLanding() }
                return
            }
            if svMode == 1 {
                if t != nil, noteInk.superview != nil { noteInk.resetPinch(); inkPinchSV2 = false } // 키우는 쪽으로 돌아오면 글씨 판 변환은 풀고 종이 칸째로. 끝 소식(t 없음)에선 안 풀어요: 새 자리가 올 때 같이
                // 종이 스크롤 층 전체(웹 종이·인용·본문 + 앱 글씨 판)를 한 변환으로: 같은 순간에 같이 움직여서 어긋나거나 늦을 수 없어요
                if let t = t, t.count == 5 {
                    if landing { finishLanding() }
                    guard let sv = noteInk.superview as? UIScrollView else { return }
                    landScroll = sv; zoomingSV = sv
                    let a = CGPoint(x: sv.layer.bounds.midX, y: sv.layer.bounds.midY) // 층 변환의 기준점(가운데)
                    let z = CGFloat(t[4]), ox = CGFloat(t[0]), oy = CGFloat(t[1])
                    let m = CGAffineTransform(translationX: (1 - z) * (ox - a.x) + CGFloat(t[2]), y: (1 - z) * (oy - a.y) + CGFloat(t[3])).scaledBy(x: z, y: z)
                    CATransaction.begin(); CATransaction.setDisableActions(true)
                    sv.layer.sublayerTransform = CATransform3DMakeAffineTransform(m)
                    CATransaction.commit()
                } else { beginLanding() }
                return
            }
            if let t = t {
                if landing { finishLanding() }
                dragLand?.cancel(); dragLand = nil; dragOffObs = nil
                liftNoteInkForPinch()
                pinchMove(t)
            } else { beginLanding() } // 앱 글씨는 손 뗀 순간 모습 그대로 두었다가 웹과 같이 바꿔요
        case "noteClear":
            landing = false; landQueue = []; landObs = []; landTimer?.cancel()
            dropPinchSnap()
            inkLayerObs = nil; inkLayerHost = nil; dragOffObs = nil; dragLand?.cancel(); dragLand = nil
            noteInk.clearAll(); noteInk.removeFromSuperview(); noteInkOn = false; pinchLifted = false; pinchHost.isHidden = true
        default: break
        }
    }

    // MARK: 필기만 네이티브 (웹 노트 위에서 애플펜슬 펜·형광펜)
    private let inkOverlay = WebInkOverlay()
    private var inkTokSeq = 0
    private var webTok = false // 웹이 번호 방식을 아는지 (옛 웹이면 예전 방식 그대로)
    private var tokWait: Bool { webTok && !inkTok.isEmpty }
    private var inkTok: [Int: CAShapeLayer] = [:] // 번호 → 웹 소식을 기다리는 임시 획 (12/6)
    // 펜을 떼지 않고 멈추면 웹의 도형 인식으로 도형 점을 받아 와요
    private func handleHold(_ pts: [SIMD3<Double>]) {
        let flat = pts.flatMap { [($0.x * 10).rounded() / 10, ($0.y * 10).rounded() / 10, ($0.z * 100).rounded() / 100] }
        guard let data = try? JSONSerialization.data(withJSONObject: flat), let json = String(data: data, encoding: .utf8) else { return }
        let scale = Double(inkConfig.scale)
        // 웹 답은 늦게 올 수 있어요(웹이 앞 획을 넣느라 바쁠 때). 그사이 펜을 떼고 새 획을 쓰고 있으면, 앞 획의 도형이 새 획에 붙어
        // 예전 자리와 지금 펜 사이에 곧은 선이 그어졌어요 (12/10 민정님: 점과 쓰던 글씨가 선으로 이어짐). 같은 획일 때만 바꿔요
        let seq = inkOverlay.seq
        webView?.evaluateJavaScript("JSON.stringify(window.lumenibSnap ? window.lumenibSnap(\(json), \(scale)) : null)") { [weak self] r, _ in
            guard let self, self.inkOverlay.seq == seq, let str = r as? String, let d = str.data(using: .utf8),
                  let obj = try? JSONSerialization.jsonObject(with: d) as? [String: Any],
                  let arr = obj["pts"] as? [Double], arr.count >= 6 else { return }
            var list: [SIMD3<Double>] = []
            var i = 0
            while i + 2 < arr.count { list.append(SIMD3(arr[i], arr[i + 1], arr[i + 2])); i += 3 }
            var open: [CGPoint]? = nil
            if (obj["kind"] as? String) == "open", let v = obj["verts"] as? [Double], v.count >= 4 {
                open = stride(from: 0, to: v.count - 1, by: 2).map { CGPoint(x: v[$0], y: v[$0 + 1]) }
            }
            self.inkOverlay.applyShape(line: (obj["line"] as? Bool) ?? false, open: open, merge: (obj["merge"] as? Double) ?? 14, rot: (obj["rot"] as? Double) ?? 0, list)
        }
    }
    private var inkConfig = WebInkConfig()

    // 창(InkWindow)이 애플펜슬 터치를 웹보다 먼저 받아서 여기로 넘겨요.
    // 펜·형광펜이고 종이 위에서 시작하면 true → 그 획은 웹에 안 가고 네이티브가 그려요.
    // iPad 기본 메뉴·팝오버·확인 창(날짜 고르기 포함)이 떠 있거나 닫히는 중에 펜슬로 누른 건 필기가 아니에요.
    // 메뉴 항목을 펜슬로 누르면 그 아래 종이에도 점이 찍혔어요 (100, 민정님)
    func inkInputAllowed(_ t: UITouch) -> Bool {
        if presentedViewController != nil || MenuButton.openCount > 0 { return false }
        if let v = t.view, !v.isDescendant(of: view) { return false } // 앱 화면 밖(메뉴 창 등)에서 시작한 터치
        return true
    }
    func inkShouldTake(_ p: CGPoint) -> Bool {
        guard inkConfig.allows(p) else { return false }
        // 펜 설정·굵기 창이 열려 있어도, 창 밖 종이에 펜슬을 대면 창을 닫고 바로 써요 (굿노트처럼)
        if let box = panelBox, let web = webView {
            if box.convert(box.bounds, to: web).contains(p) { return false }
            closePanel()
        }
        webView?.evaluateJavaScript("window.lumenibCloseMenus && window.lumenibCloseMenus()", completionHandler: nil)
        return true
    }
    private var relaying = false
    // 굿노트처럼: 종이가 미끄러지듯 스크롤되는 중에 펜슬을 대면 스크롤을 그 자리에서 멈춰요
    // 펜슬이 닿아 있는 동안 스크롤 잠금.
    // 예전엔 스크롤 장치(제스처)를 껐다 켰는데, 그러면 웹킷이 다음 펜슬 터치를 붙잡아 둬서 툴바가 한동안 안 눌렸어요.
    // 이제 장치는 건드리지 않고, 손으로 끌려서 움직이면 원래 자리로 되돌려 놓기만 해요 (자동 스크롤처럼 코드로 움직이는 건 그대로 둬요)
    private var lockedScrolls: [(sv: UIScrollView, at: CGPoint)] = []
    // 맨 위 제목줄(툴바·뒤로·완료)만: 종이·성경 목록 위의 펜슬은 건드리지 않아요
    func isTopBar(_ p: CGPoint) -> Bool { inkConfig.area.isEmpty ? p.y < 100 : p.y < inkConfig.area.minY - 4 }
    func unlockScrollsIfIdle() { lockedScrolls = [] }
    private func unlockScrolls() { lockedScrolls = []; palmHold = [] }
    // 펜슬을 대는 동안 닿아 있던 손(손바닥·손가락)은 펜슬을 뗀 뒤에도 그 손을 다 뗄 때까지 종이를 못 움직여요 (12/11 민정님: 쓰려고 하면 종이가 움직임)
    private var palmHold: Set<ObjectIdentifier> = []
    private var activeFingers: [UITouch] = []
    var palmHolding: Bool { !palmHold.isEmpty }
    // 창에 오는 모든 터치마다: 펜슬이 닿아 있거나 손이 붙잡혀 있으면, 손으로 끌린 스크롤을 펜슬이 닿은 자리로 바로 되돌려요
    func touchesSeen(_ all: Set<UITouch>, pencilActive: Bool) {
        activeFingers = all.filter { $0.type != .pencil && $0.phase != .ended && $0.phase != .cancelled }
        if !palmHold.isEmpty {
            for t in all where t.phase == .ended || t.phase == .cancelled { palmHold.remove(ObjectIdentifier(t)) }
            if palmHold.isEmpty { lockedScrolls = []; return }
            holdScrolls(); return
        }
        if pencilActive && !lockedScrolls.isEmpty { holdScrolls() }
    }
    private func endScrollLock() {
        if !lockedScrolls.isEmpty, !activeFingers.isEmpty { palmHold = Set(activeFingers.map { ObjectIdentifier($0) }) }
        else { unlockScrolls() }
    }
    private func holdScrolls() {
        for i in lockedScrolls.indices {
            let sv = lockedScrolls[i].sv
            if sv.isDragging || sv.isDecelerating { sv.setContentOffset(lockedScrolls[i].at, animated: false) }
            else { lockedScrolls[i].at = sv.contentOffset }
        }
    }
    private func stopScrolling(at p: CGPoint) {
        guard let web = webView else { return }
        var v = web.hitTest(p, with: nil)
        while let cur = v, cur !== web {
            if let sv = cur as? UIScrollView {
                if sv.isDecelerating || sv.isDragging { sv.setContentOffset(sv.contentOffset, animated: false) }
                // 펜슬이 종이에 닿아 있는 동안은 이 스크롤을 잠가요 (도구를 바꾼 직후 빠르게 쓰면 웹이 막기 전에 스크롤이 시작되곤 했어요)
                lockedScrolls.append((sv, sv.contentOffset))
                // 종이 스크롤은 손가락으로만 움직여요. 확대한 상태에서 펜슬로 쓰면 종이가 같이 끌려가던 것 (11/23)
                // (제스처를 끄면 웹킷이 펜슬 탭을 붙잡아서 안 되고, 펜슬만 빼 두는 건 괜찮아요)
                sv.panGestureRecognizer.allowedTouchTypes = [NSNumber(value: UITouch.TouchType.direct.rawValue)]
            }
            v = cur.superview
        }
    }
    private var inkLastPoint: SIMD3<Double>?
    func inkBegin(_ p: SIMD3<Double>) {
        stopScrolling(at: CGPoint(x: p.x, y: p.y))
        relaying = inkConfig.relay
        inkLastPoint = p
        erasing = relaying && inkConfig.eraser && noteInk.superview != nil
        if erasing { noteInk.eraseBegin(); eraseNative(p) }
        lassoing = relaying && noteInk.superview != nil && inkConfig.startsNewLasso(CGPoint(x: p.x, y: p.y))
        if lassoing, let web = webView { noteInk.lassoBegin(noteInk.convert(CGPoint(x: p.x, y: p.y), from: web)) }
        if relaying { relay("down", [p]) } else { inkOverlay.begin(p) }
    }
    func inkMove(_ pts: [SIMD3<Double>], _ pred: [SIMD3<Double>]) {
        holdScrolls()
        if let l = pts.last { inkLastPoint = l }
        if erasing { pts.forEach(eraseNative) }
        if lassoing, let web = webView { noteInk.lassoAdd(pts.map { noteInk.convert(CGPoint(x: $0.x, y: $0.y), from: web) }) }
        if relaying { relay("move", pts) } else { inkOverlay.add(pts, predicted: pred) }
    }
    private var erasing = false
    private var lassoing = false
    private func eraseNative(_ p: SIMD3<Double>) {
        guard let web = webView else { return }
        let q = noteInk.convert(CGPoint(x: p.x, y: p.y), from: web)
        noteInk.erase(at: q, r: inkConfig.eraserR, whole: inkConfig.eraserWhole)
    }
    func inkCancel() { unlockScrolls(); if erasing { erasing = false; noteInk.eraseEnd() }; if lassoing { lassoing = false; noteInk.lassoEnd(after: 0) }; if relaying { relay("cancel", []) } else { inkOverlay.clear() } }
    // 지우개·올가미 펜슬 움직임을 웹에 넘기기.
    // 움직일 때마다 바로 보내면 웹이 처리하기 전에 계속 쌓여서, 펜을 뗀 뒤에도 한동안 밀린 걸 처리하느라 화면이 멈추고
    // 툴바 누름도 늦게 먹혔어요. 이제 앞의 묶음을 웹이 다 처리한 뒤에 그동안 모인 움직임을 한 번에 보내요
    private var relayInFlight = false
    private var relayPending: [SIMD3<Double>] = []
    private func relayJS(_ type: String, _ pts: [SIMD3<Double>]) -> String {
        let arr = pts.map { "[\(($0.x * 10).rounded() / 10),\(($0.y * 10).rounded() / 10),\(($0.z * 100).rounded() / 100)]" }.joined(separator: ",")
        let ring = type == "up" ? "" : "window.__nativeEraser=\(erasing ? 1 : 0);window.__nativeLasso=\(lassoing ? 1 : 0);" // 앱이 지우개 동그라미·올가미 선을 그리면 웹은 안 그려요
        return ring + "window.lumenibPointer && window.lumenibPointer('\(type)', [\(arr)]);"
    }
    private func pumpRelay() {
        guard !relayInFlight, !relayPending.isEmpty, let web = webView else { return }
        let pts = relayPending; relayPending = []
        relayInFlight = true
        web.evaluateJavaScript(relayJS("move", pts)) { [weak self] _, _ in self?.relayInFlight = false; self?.pumpRelay() }
    }
    private func relay(_ type: String, _ pts: [SIMD3<Double>]) {
        if type == "move" { relayPending += pts; pumpRelay(); return }
        // 시작·끝은 바로 보내요 (쌓여 있던 움직임을 먼저 붙여서 순서를 지켜요)
        var js = ""
        if !relayPending.isEmpty { js += relayJS("move", relayPending); relayPending = [] }
        js += relayJS(type, pts)
        webView?.evaluateJavaScript(js, completionHandler: nil)
    }

    // 노트 종이 스크롤만 손가락으로만 스크롤되게 해요 (성경 목록 같은 다른 스크롤은 펜슬로도 돼요).
    // 그래야 올가미·지우개처럼 웹이 받는 펜슬 획이 도구를 바꾼 직후에도 스크롤로 바뀌지 않아요.
    func pencilNeverScrolls() {
        guard let web = webView else { return }
        let root = web.scrollView
        let fingers = [NSNumber(value: UITouch.TouchType.direct.rawValue)]
        let both = [NSNumber(value: UITouch.TouchType.direct.rawValue), NSNumber(value: UITouch.TouchType.pencil.rawValue)]
        let area = inkConfig.enabled ? inkConfig.area : .zero
        func walk(_ v: UIView) {
            if let sv = v as? UIScrollView, sv !== root {
                let f = sv.convert(sv.bounds, to: web)
                // 웹이 알려 준 종이 영역과 거의 같은 스크롤 영역 = 노트 종이
                let isPaper = !area.isEmpty && abs(f.minX - area.minX) < 24 && abs(f.minY - area.minY) < 24 && abs(f.width - area.width) < 48 && abs(f.height - area.height) < 48
                let want = isPaper ? fingers : both
                if sv.panGestureRecognizer.allowedTouchTypes != want { sv.panGestureRecognizer.allowedTouchTypes = want }
            }
            v.subviews.forEach(walk)
        }
        walk(root)
    }

    private let lassoView = LassoMenuView()
    private func showLassoMenu(_ b: [String: Any]) {
        guard let web = webView else { return }
        if lassoView.superview !== web {
            lassoView.frame = web.bounds; lassoView.autoresizingMask = [.flexibleWidth, .flexibleHeight]
            lassoView.onTap = { [weak self] a, c, hl in
                var arg = "'\(a)'"
                if let c { arg += ", '\(c)', \(hl)" }
                self?.js("window.__lumenibLasso && window.__lumenibLasso(\(arg))")
            }
            web.addSubview(lassoView)
        }
        web.bringSubviewToFront(lassoView) // 글씨 판·쓰는 중 선보다 위
        lassoView.update(b)
    }
    private func setupInk() {
        guard let web = webView else { return }
        // 웹뷰 위에 고정 (웹뷰 안 스크롤과 상관없이 화면 좌표 그대로)
        inkOverlay.frame = web.bounds
        inkOverlay.autoresizingMask = [.flexibleWidth, .flexibleHeight]
        web.addSubview(inkOverlay)
        inkOverlay.onHold = { [weak self] pts in self?.handleHold(pts) }
        inkOverlay.blendHost = noteInk // 형광펜을 판 안에서 그려 겹친 곳이 쓰는 중에도 진하게 (12/7)
        #if DEBUG
        hlTestObserve()
        #endif
    }
    #if DEBUG
    // 시뮬레이터 점검용 (12/7): `simctl spawn booted notifyutil -p lumen.hl1|hl2|hl3|diag` 로 펜슬 없이 형광펜 획을 그려요
    private func hlTestObserve() {
        let c = CFNotificationCenterGetDarwinNotifyCenter()
        for n in ["lumen.hl1", "lumen.hl2", "lumen.hl3", "lumen.diag", "lumen.js", "lumen.many", "lumen.lasso", "lumen.pen", "lumen.pen2", "lumen.pen3", "lumen.pen4", "lumen.pen5", "lumen.replay", "lumen.dot", "lumen.race"] {
            CFNotificationCenterAddObserver(c, Unmanaged.passUnretained(self).toOpaque(), { _, obs, name, _, _ in
                guard let obs, let name else { return }
                let me = Unmanaged<PencilBridgeViewController>.fromOpaque(obs).takeUnretainedValue()
                let k = name.rawValue as String
                DispatchQueue.main.async { me.hlTest(k) }
            }, n as CFString, nil, .deliverImmediately)
        }
    }
    private func hlTest(_ k: String) {
        let a = inkConfig.area
        let cx = a.midX, cy = a.minY + a.height * 0.45
        func line(_ p0: CGPoint, _ p1: CGPoint) -> [SIMD3<Double>] { (0...40).map { i in let t = Double(i) / 40; return SIMD3(Double(p0.x) + (Double(p1.x) - Double(p0.x)) * t, Double(p0.y) + (Double(p1.y) - Double(p0.y)) * t, 0.5) } }
        let dir = "/private/tmp/claude-501/s/048169407438/scratchpad/"
        switch k {
        case "lumen.js":
            let js = (try? String(contentsOfFile: dir + "sim.js", encoding: .utf8)) ?? "'no file'"
            webView?.evaluateJavaScript(js) { r, e in
                let out = e.map { "ERR \($0)" } ?? String(describing: r ?? "nil")
                try? out.write(toFile: dir + "sim-out.txt", atomically: true, encoding: .utf8)
            }
            return
        case "lumen.hl1":
            let pts = line(CGPoint(x: cx - 200, y: cy), CGPoint(x: cx + 200, y: cy))
            inkBegin(pts[0]); for p in pts.dropFirst() { inkMove([p], []) }; inkEnd()
        case "lumen.hl2":
            let pts = line(CGPoint(x: cx, y: cy - 150), CGPoint(x: cx + 20, y: cy + 150))
            inkBegin(pts[0]); for p in pts.dropFirst() { inkMove([p], []) }
        case "lumen.hl3": inkEnd(); inkOverlay.onHold = { [weak self] pts in self?.handleHold(pts) }
        case "lumen.many":
            for j in 0..<24 {
                let y = cy - 160 + CGFloat(j % 12) * 26, dx = CGFloat(j / 12) * 40
                let pts = line(CGPoint(x: cx - 260 + dx, y: y), CGPoint(x: cx + 220 + dx, y: y + 30))
                inkBegin(pts[0]); for p in pts.dropFirst() { inkMove([p], []) }; inkEnd()
            }
        case "lumen.pen2": // 쓰는 중에서 멈춤 (뗀 뒤와 같은지 보려고, lumen.hl3 으로 떼요)
            let w = inkConfig.width * Double(inkConfig.scale) * 1.25, x = Double(cx) - 250, y0 = Double(cy) + 40
            var b = (0...40).map { i in SIMD3(x, y0 + Double(i), 0.4) }
            b += [SIMD3(x + w * 0.3, y0 + 40 + w * 0.25, 0.15), SIMD3(x + w * 0.65, y0 + 40 + w * 0.35, 0.06)]
            inkOverlay.onHold = nil // 멈춰 있는 동안 도형으로 안 바뀌게
            inkBegin(b[0]); for q in b.dropFirst() { inkMove([q], []) }
        case "lumen.pen3":
            // 볼펜 시작 미끄러짐 (12/7): 닿는 순간 힘이 약하고 옆에서 미끄러져 들어옴 (4개) · 힘 준 채 시작한 갈고리 (2개)
            let w = inkConfig.width * Double(inkConfig.scale) * 1.25
            func stroke(_ body: [SIMD3<Double>]) { inkBegin(body[0]); for q in body.dropFirst() { inkMove([q], []) }; inkEnd() }
            for j in 0..<6 {
                let x = Double(cx) - 250 + Double(j) * 40, y0 = Double(cy) + 60, side = j % 2 == 0 ? 1.0 : -1.0
                let f = j < 4 ? [0.05, 0.12, 0.2] : [0.38, 0.38, 0.38]
                var b = [SIMD3(x + side * w * 0.8, y0 - w * 0.3, f[0]), SIMD3(x + side * w * 0.5, y0 - w * 0.2, f[1]), SIMD3(x + side * w * 0.2, y0 - w * 0.05, f[2])]
                b += (0...40).map { i in SIMD3(x, y0 + Double(i), 0.4) }
                stroke(b)
            }
        case "lumen.pen":
            // 볼펜 끝 미끄러짐 (12/7): 세로획 끝에서 힘이 빠지며 옆으로 비껴감 · 힘 준 채 튕김 · ㄱ · 작은 원
            let w = inkConfig.width * Double(inkConfig.scale) * 1.25
            func stroke(_ body: [SIMD3<Double>]) { inkBegin(body[0]); for q in body.dropFirst() { inkMove([q], []) }; inkEnd() }
            for j in 0..<6 {
                let x = Double(cx) - 250 + Double(j) * 40, y0 = Double(cy) - 120
                var b = (0...40).map { i in SIMD3(x, y0 + Double(i), 0.4) }
                let side = j % 2 == 0 ? 1.0 : -1.0
                if j < 4 { b += [SIMD3(x + side * w * 0.3, y0 + 40 + w * 0.25, 0.15), SIMD3(x + side * w * 0.65, y0 + 40 + w * 0.35, 0.06), SIMD3(x + side * w * 0.8, y0 + 40 + w * 0.3, 0.05)] }
                else { b += [SIMD3(x + side * w * 0.4, y0 + 40 + w * 0.3, 0.38), SIMD3(x + side * w * 0.9, y0 + 40 + w * 0.5, 0.36)] } // 힘 준 채 튕김: 남아요
                stroke(b)
            }
            // ㄱ
            do {
                let x0 = Double(cx) + 20, y0 = Double(cy) - 120
                var b = (0...50).map { i in SIMD3(x0 + Double(i), y0, 0.4) }
                b += (1...40).map { i in SIMD3(x0 + 50, y0 + Double(i), 0.4) }
                b += [SIMD3(x0 + 50, y0 + 41, 0.1)]
                stroke(b)
            }
            // 작은 원 (힘 준 채)
            do {
                let ox = Double(cx) + 150, oy = Double(cy) - 100, r = 12.0
                let b = (0...60).map { i -> SIMD3<Double> in let t = Double(i) / 60 * 2.1 * .pi; return SIMD3(ox + r * cos(t), oy + r * sin(t), 0.4) }
                stroke(b)
            }
        case "lumen.race":
            // 도형 답이 늦게 올 때 (12/10): 오른쪽 짧은 가로획을 쓰고 0.6초 멈춤 → 뗌 → 왼쪽에 새 가로획. 웹 lumenibSnap 을 일부러 늦춰 두고 봐요
            let at = { (ms: Double, f: @escaping () -> Void) in DispatchQueue.main.asyncAfter(deadline: .now() + ms / 1000, execute: f) }
            inkOverlay.onHold = { [weak self] pts in self?.handleHold(pts) }
            let circ = FileManager.default.fileExists(atPath: dir + "race-circle.txt")
            let a = circ ? (0...60).map { i -> SIMD3<Double> in let t = -Double.pi / 2 + Double(i) / 60 * 2.05 * .pi; return SIMD3(Double(cx) + 150 + 16 * cos(t), Double(cy) + 16 * sin(t), 0.4) }
                         : (0...30).map { i in SIMD3(Double(cx) + 150 + Double(i) * 2, Double(cy), 0.4) }
            inkBegin(a[0]); for q in a.dropFirst() { inkMove([q], []) }
            at(700) { [weak self] in self?.inkEnd() }
            let b = (0...40).map { i in SIMD3(Double(cx) - 250 + Double(i) * 2, Double(cy) + 4, 0.4) }
            at(760) { [weak self] in self?.inkBegin(b[0]) }
            for (i, q) in b.dropFirst().enumerated() { at(780 + Double(i) * 16) { [weak self] in self?.inkMove([q], []) } }
            at(780 + 40 * 16 + 100) { [weak self] in self?.inkEnd() }
        case "lumen.dot": // 펜이 막 닿은 순간 (점 하나, 12/9): 화면을 찍고 lumen.hl3 으로 떼요
            inkOverlay.onHold = nil
            inkBegin(SIMD3(Double(cx) - 150, Double(cy) + 20, 0.3))
        case "lumen.replay":
            // 펜 입력 기록 다시 그리기 (12/9): scratchpad/pen-replay.json 의 획을 기록된 시간 그대로 (이벤트 단위로 합친 점을 넘겨요)
            guard let d = try? Data(contentsOf: URL(fileURLWithPath: dir + "pen-replay.json")), let o = try? JSONSerialization.jsonObject(with: d) as? [String: Any],
                  let list = o["strokes"] as? [[String: Any]] else { return }
            let pick = (try? String(contentsOfFile: dir + "pen-replay-pick.txt", encoding: .utf8))?.split(separator: ",").compactMap { Int($0.trimmingCharacters(in: .whitespacesAndNewlines)) }
            let dx = Double((try? String(contentsOfFile: dir + "pen-replay-dx.txt", encoding: .utf8))?.trimmingCharacters(in: .whitespacesAndNewlines) ?? "0") ?? 0
            let dy = Double((try? String(contentsOfFile: dir + "pen-replay-dy.txt", encoding: .utf8))?.trimmingCharacters(in: .whitespacesAndNewlines) ?? "0") ?? 0
            var start = 0.0
            for (si, st) in list.enumerated() where pick == nil || pick!.contains(si) {
                guard let rows = st["pts"] as? [[Double]], let first = rows.first else { continue }
                let P = { (r: [Double]) in SIMD3(r[1] + dx, r[2] + dy, min(1, max(0.05, r[3] < 0 ? 0.5 : r[3]))) }
                let at = { (ms: Double, f: @escaping () -> Void) in DispatchQueue.main.asyncAfter(deadline: .now() + (start + ms) / 1000, execute: f) }
                inkOverlay.onHold = nil
                at(0) { [weak self] in self?.inkBegin(P(first)) }
                var groups: [Int: [[Double]]] = [:]
                for r in rows.dropFirst() where r[6] == 1 || r[6] == 2 || r[6] == 3 { groups[Int(r[5]), default: []].append(r) }
                var lastMs = 0.0
                for e in groups.keys.sorted() {
                    let g = groups[e]!, mv = g.filter { $0[6] == 1 }, pr = g.filter { $0[6] == 2 }, up = g.first { $0[6] == 3 }
                    let ms = (mv.last ?? g.last!)[0]; lastMs = max(lastMs, ms)
                    if let up { at(up[0]) { [weak self] in self?.inkMove([P(up)], []); self?.inkEnd() } }
                    else { at(ms) { [weak self] in self?.inkMove(mv.map(P), pr.map(P)) } }
                }
                start += lastMs + 400
            }
            DispatchQueue.main.asyncAfter(deadline: .now() + start / 1000 + 0.5) { [weak self] in self?.inkOverlay.onHold = { [weak self] pts in self?.handleHold(pts) } }
        case "lumen.pen4", "lumen.pen5":
            // 지나간 자리가 다시 움직이는지 (12/9): 작은 ㅇ·ㄱ을 반쯤 쓰고 멈춤(pen4) → 나머지를 쓰고 뗌(pen5). 두 화면의 앞부분 픽셀을 비교해요
            let ox = Double(cx) - 150, oy = Double(cy) + 20, r = inkConfig.width * Double(inkConfig.scale) * 1.6
            var b = (0...80).map { i -> SIMD3<Double> in let t = -Double.pi / 2 + Double(i) / 80 * 2.05 * .pi; return SIMD3(ox + r * cos(t), oy + r * sin(t), 0.45) }
            b += (1...30).map { i in SIMD3(ox + r * 0.9 + Double(i) * 1.5, oy - r - 10, 0.45) }
            b += (1...30).map { i in SIMD3(ox + r * 0.9 + 45, oy - r - 10 + Double(i) * 1.5, 0.45) }
            let half = 60
            inkOverlay.onHold = nil
            if k == "lumen.pen4" { inkBegin(b[0]); for q in b[1..<half] { inkMove([q], []) } }
            else { for q in b[half...] { inkMove([q], []) }; inkEnd(); inkOverlay.onHold = { [weak self] pts in self?.handleHold(pts) } }
        case "lumen.lasso":
            let pts = (0...60).map { i -> SIMD3<Double> in let t = Double(i) / 60 * 2 * .pi * 1.05; return SIMD3(Double(cx) + 300 * cos(t), Double(cy) + 200 * sin(t), 0.5) }
            inkBegin(pts[0])
            var i = 1
            func step() { guard i < pts.count else { inkEnd(); return }; inkMove([pts[i]], []); i += 1; DispatchQueue.main.asyncAfter(deadline: .now() + 0.008) { step() } }
            step()
        default:
            print("[hltest] tool=\(inkConfig.tool) area=\(a) noteInk.window=\(noteInk.window != nil) superview=\(String(describing: noteInk.superview.map { type(of: $0) }))")
        }
        print("[hltest] \(k) center=\(cx),\(cy)")
    }
    #endif

    // iPad '손글씨 입력(Scribble)'을 이 앱 화면에서 꺼요 (69~, 11/29).
    // 켜져 있으면 펜슬로 글자 칸(설교 제목·설교자) 근처에 쓴 글씨를 iPad가 가로채서, 썼다가 바로 사라졌어요 (테스터 제보)
    private let scribbleBlocker = ScribbleBlocker()
    private func blockScribble() {
        guard let web = webView else { return }
        func walk(_ v: UIView) {
            if !v.interactions.contains(where: { ($0 as? UIScribbleInteraction)?.delegate === scribbleBlocker }) && String(describing: type(of: v)).contains("WKContentView") {
                v.addInteraction(UIScribbleInteraction(delegate: scribbleBlocker))
            }
            v.subviews.forEach(walk)
        }
        walk(web)
        if !web.interactions.contains(where: { $0 is UIScribbleInteraction }) { web.addInteraction(UIScribbleInteraction(delegate: scribbleBlocker)) }
    }

    func inkEnd() {
        endScrollLock()
        if erasing { erasing = false; noteInk.eraseEnd() }
        if lassoing { lassoing = false; noteInk.lassoEnd() }
        if relaying { relay("up", [inkLastPoint ?? SIMD3(0, 0, 0.5)]); relaying = false; return }
        do {
            let q: Double = inkOverlay.shaped ? 100 : 10 // 도형(원)은 더 촘촘하게 (확대 시 지글거림)
            let pts = inkOverlay.keptPts.map { [($0.x * q).rounded() / q, ($0.y * q).rounded() / q, ($0.z * 100).rounded() / 100] }
            guard let data = try? JSONSerialization.data(withJSONObject: pts), let json = String(data: data, encoding: .utf8) else { inkOverlay.clear(); return }
            // 웹이 노트에 넣어 다시 그린 다음에 지워서 깜빡이지 않게
            let shaped = inkOverlay.shaped
            let kept = inkOverlay.commit()
            // 획마다 번호를 붙여 넘겨요 (12/6). 새 웹은 그 번호로 받았는지·판에 넣었는지 알려 줘서, 앱은 그 획만 옮기거나 지워요.
            // 예전엔 "가장 오래된 임시 획"으로 짐작해서, 빠르게 쓰다 한 획이 거절되면 다음 획과 엇갈려 획이 사라졌어요
            inkTokSeq += 1
            let tok = inkTokSeq
            inkTok[tok] = kept
            webView?.evaluateJavaScript("window.lumenibInk && window.lumenibInk(\(json), {shape: \(shaped), tok: \(tok), fix: 4})") { [weak self] r, _ in
                guard let self else { return }
                if (r as? Bool) == false { self.inkTok[tok] = nil; self.inkOverlay.drop(kept); return } // 웹이 못 받았어요(예: 종이 밖)
                if (r as? String) == "tok" {
                    self.webTok = true
                    // 새 웹: 판에 넣었다는 소식(notePage tok · inkDrawn tok)을 기다려요. 그래도 안 오면 5초 뒤에 지워요
                    DispatchQueue.main.asyncAfter(deadline: .now() + 5) { [weak self] in
                        guard let self, self.inkTok[tok] != nil else { return }
                        self.inkTok[tok] = nil; self.inkOverlay.drop(kept)
                    }
                } else {
                    // 옛 웹(번호를 모름): 예전처럼
                    self.webTok = false
                    self.inkTok[tok] = nil
                    DispatchQueue.main.asyncAfter(deadline: .now() + 0.6) { [weak self] in self?.inkOverlay.drop(kept) }
                }
            }
        }
    }

    // MARK: 펜 설정 · 굵기 창을 진짜 iPad 창(팝오버)으로

    private static let styleKeys = ["ball", "fountain", "brush"]
    private func anchorRect(_ b: [String: Any]) -> CGRect {
        let a = (b["anchor"] as? [Any])?.map { ($0 as? NSNumber)?.doubleValue ?? 0 } ?? [0, 0, 1, 1]
        return a.count == 4 ? CGRect(x: a[0], y: a[1], width: a[2], height: a[3]) : .zero
    }
    // 툴바의 '더 보기' 창(.tb-menu)과 같은 모양: 흰 바탕, 연한 테두리, 둥근 모서리 14, 그림자. 라이트/다크 상관없이 같아요.
    private var panel: UIViewController?
    private var panelBox: UIView?
    private var panelClosedAt: (Date, CGRect)?
    var panelFrameInWindow: CGRect? { panelBox.map { $0.convert($0.bounds, to: nil) } }

    func closePanel(touchAt p: CGPoint? = nil) {
        guard let vc = panel, let box = panelBox else { return }
        // 툴바 버튼을 다시 눌러 닫은 경우, 곧바로 오는 '열기' 요청은 무시하려고 기억해요
        if let p, let web = webView { panelClosedAt = (Date(), CGRect(origin: web.convert(p, from: nil), size: .zero)) } else { panelClosedAt = nil }
        vc.willMove(toParent: nil); box.removeFromSuperview(); vc.removeFromParent()
        panel = nil; panelBox = nil
    }

    private func presentPopover(_ vc: UIViewController, _ rect: CGRect) {
        guard let web = webView else { return }
        if let (t, r) = panelClosedAt, Date().timeIntervalSince(t) < 0.7, rect.insetBy(dx: -8, dy: -8).contains(r.origin) { panelClosedAt = nil; return }
        closePanel()
        vc.overrideUserInterfaceStyle = .light
        vc.loadViewIfNeeded() // 창 크기(preferredContentSize)는 화면을 만들 때 정해져요
        let W = vc.preferredContentSize.width, H0 = vc.preferredContentSize.height
        let box = UIView()
        box.layer.cornerRadius = 14
        box.layer.borderWidth = 1
        box.layer.borderColor = UIColor(hexString: "#e8e8e8").cgColor
        box.layer.shadowColor = UIColor.black.cgColor
        box.layer.shadowOpacity = 0.12; box.layer.shadowRadius = 8; box.layer.shadowOffset = CGSize(width: 0, height: 4)
        box.backgroundColor = .white
        let host = web.bounds
        let top = rect.maxY + 8
        let H = min(H0, host.height - top - 16)
        let x = min(max(16, rect.midX - W / 2), host.width - W - 16)
        box.frame = CGRect(x: x, y: top, width: W, height: H)
        addChild(vc)
        vc.view.frame = box.bounds
        vc.view.layer.cornerRadius = 14; vc.view.clipsToBounds = true
        box.addSubview(vc.view)
        web.addSubview(box)
        vc.didMove(toParent: self)
        panel = vc; panelBox = box
        // 먼저 자리를 다 잡아야 펜 종류 탭 선택이 옆에서 미끄러져 들어오지 않아요 (애니메이션 없이)
        UIView.performWithoutAnimation { box.layoutIfNeeded(); vc.view.setNeedsLayout(); vc.view.layoutIfNeeded(); vc.view.subviews.forEach { $0.layoutIfNeeded() } }
        box.alpha = 0; UIView.animate(withDuration: 0.15) { box.alpha = 1 }
    }
    // 웹 창 안의 슬라이더 자리에 진짜 iOS 슬라이더를 겹쳐 놓아요 (형광펜 투명도 등)
    // 웹 창 안의 슬라이더 자리에 띄우는 진짜 iPad 슬라이더. 한 창에 여러 개(형광펜 투명도·손떨림 보정)라 id별로 둬요 (11/23)
    private var webSliders: [String: (slider: UISlider, step: Double)] = [:]
    private func showWebSlider(_ b: [String: Any]) {
        guard let web = webView else { return }
        let r = anchorRect(b), id = b["id"] as? String ?? ""
        let sl = webSliders[id]?.slider ?? UISlider()
        sl.minimumValue = Float(b["min"] as? Double ?? 0); sl.maximumValue = Float(b["max"] as? Double ?? 100)
        sl.value = Float(b["value"] as? Double ?? 0)
        sl.tintColor = .lumenTextPrimary
        sl.overrideUserInterfaceStyle = .light // '더 보기' 계열 창은 늘 흰 바탕
        sl.frame = CGRect(x: r.minX, y: r.midY - 15, width: r.width, height: 30)
        sl.accessibilityIdentifier = id
        if webSliders[id] == nil {
            sl.addTarget(self, action: #selector(webSliderChanged(_:)), for: .valueChanged)
            sl.addTarget(self, action: #selector(webSliderDone(_:)), for: [.touchUpInside, .touchUpOutside, .touchCancel])
            web.addSubview(sl)
        }
        webSliders[id] = (sl, b["step"] as? Double ?? 1)
    }
    private func removeWebSlider(_ id: String?) {
        if let id = id, !id.isEmpty { webSliders[id]?.slider.removeFromSuperview(); webSliders[id] = nil; return }
        for (_, v) in webSliders { v.slider.removeFromSuperview() }
        webSliders = [:]
    }
    private func webSliderValue(_ s: UISlider) -> Double { let st = webSliders[s.accessibilityIdentifier ?? ""]?.step ?? 1; return (Double(s.value) / st).rounded() * st }
    @objc private func webSliderChanged(_ s: UISlider) { js("window.lumenibSlider && window.lumenibSlider('\(s.accessibilityIdentifier ?? "")', \(webSliderValue(s)), false)") }
    @objc private func webSliderDone(_ s: UISlider) { js("window.lumenibSlider && window.lumenibSlider('\(s.accessibilityIdentifier ?? "")', \(webSliderValue(s)), true)") }

    private func js(_ code: String) { webView?.evaluateJavaScript(code, completionHandler: nil) }
    private lazy var membership = Membership(send: { [weak self] code in self?.js(code) })

    private func presentPenSettings(_ b: [String: Any]) {
        let keys = Self.styleKeys
        let style = LumenPenStyle(rawValue: keys.firstIndex(of: b["style"] as? String ?? "") ?? 0) ?? .ball
        var opts: [LumenPenStyle: [String: Double]] = [:]
        for (k, v) in (b["opts"] as? [String: Any] ?? [:]) {
            guard let i = keys.firstIndex(of: k), let st = LumenPenStyle(rawValue: i) else { continue }
            opts[st] = (v as? [String: Any])?.compactMapValues { ($0 as? NSNumber)?.doubleValue } ?? [:]
        }
        let vc = LumenPenSettingsViewController(style: style, opts: opts, color: b["color"] as? String ?? "#111111")
        vc.onChange = { [weak self] st, o in
            let dict = o[st] ?? [:]
            guard let data = try? JSONSerialization.data(withJSONObject: dict), let json = String(data: data, encoding: .utf8) else { return }
            self?.js("window.lumenibSetPen('\(keys[st.rawValue])', \(json))")
        }
        presentPopover(vc, anchorRect(b))
    }

    private func presentSizeSlider(_ b: [String: Any]) {
        let t = b["tool"] as? String ?? "pen", idx = b["idx"] as? Int ?? 0
        let vc = LumenSizeSliderViewController(title: t == "pen" ? "펜 굵기" : t == "hl" ? "형광펜 굵기" : "지우개 크기",
                                               value: b["value"] as? Double ?? 2.6, min: b["min"] as? Double ?? 0.6, max: b["max"] as? Double ?? 10,
                                               step: t == "pen" ? 0.1 : 1, defaultValue: b["def"] as? Double ?? 2.6)
        vc.onChange = { [weak self] v, done in self?.js("window.lumenibSetSize('\(t)', \(idx), \(v), \(done))") }
        presentPopover(vc, anchorRect(b))
    }

    // 웹앱의 화면 모드(라이트/다크)를 기억해서, 앱을 켤 때 웹이 뜨기 전 바탕색도 맞춰요
    // 화면 모드: "system"(기본, iPad 설정 따름) · "light" · "dark" (11/26)
    // system이면 앱이 모드를 덮어쓰지 않아서 웹의 prefers-color-scheme가 iPad 설정을 그대로 따라가요
    private func applyTheme(_ t: String?) {
        let style: UIUserInterfaceStyle = t == "light" ? .light : t == "dark" ? .dark : .unspecified
        overrideUserInterfaceStyle = style
        view.window?.overrideUserInterfaceStyle = style
        updateThemeBackground()
    }
    private func updateThemeBackground() {
        let light = traitCollection.userInterfaceStyle != .dark
        let bg = light ? UIColor(red: 0xF7 / 255.0, green: 0xF7 / 255.0, blue: 0xF7 / 255.0, alpha: 1) : .black
        view.backgroundColor = bg
        webView?.backgroundColor = bg
        webView?.scrollView.backgroundColor = bg
        webView?.isOpaque = false
    }
    override func traitCollectionDidChange(_ previousTraitCollection: UITraitCollection?) {
        super.traitCollectionDidChange(previousTraitCollection)
        updateThemeBackground()
    }

    func userContentController(_ userContentController: WKUserContentController, didReceive message: WKScriptMessage) {
        guard let body = message.body as? [String: Any], let action = body["action"] as? String else { return }
        if message.name == "lumenibCanvas" { noteCanvasMessage(body); return }
        if message.name == "lumenibStore" { membership.scene = view.window?.windowScene; membership.handle(body); return }
        if action == "appleSignIn" { startAppleSignIn(); return }
        if action == "mail", let s = body["url"] as? String, let u = URL(string: s) {
            UIApplication.shared.open(u, options: [:]) { [weak self] ok in if !ok { self?.js("window.lumenibMailFailed && window.lumenibMailFailed()") } }
            return
        }
        if action == "oauth", let s = body["url"] as? String, let u = URL(string: s) { startWebAuth(u, scheme: (body["scheme"] as? String) ?? "lumenib"); return }
        if action == "barSnap" { // 12/11 시제품: 창이 뜨면 헤더를 사진으로 찍어 웹에 넘기고 앱 헤더는 숨겨요 → 어두운 막이 웹 한 장뿐이라 경계가 없어요
            let mode = body["mode"] as? String ?? ""
            if mode == "take", let web = webView {
                let h = CGFloat((body["h"] as? NSNumber)?.doubleValue ?? 0)
                guard h > 0 else { return }
                let fmt = UIGraphicsImageRendererFormat(); fmt.scale = web.window?.screen.scale ?? 2; fmt.opaque = true
                let img = UIGraphicsImageRenderer(size: CGSize(width: web.bounds.width, height: h), format: fmt).image { _ in
                    web.drawHierarchy(in: web.bounds, afterScreenUpdates: false)
                }
                guard let data = img.pngData() else { return }
                js("window.lumenibBarSnap && window.lumenibBarSnap('data:image/png;base64,\(data.base64EncodedString())', \(h))")
            } else if mode == "hide" { topBar.snapHidden = true }
            else if mode == "show" { topBar.snapHidden = false }
            return
        }
        if action == "topBar" {
            topBar.update(body); if let web = webView { web.bringSubviewToFront(topBar) }
            // 페이지를 새로 불러오면 --win-left가 지워져서, 위 줄 소식이 올 때 다시 넣어 줘요 (59~)
            if winLeft > 0, (body["winLeft"] as? NSNumber)?.doubleValue != Double(Int(winLeft.rounded())) { js("document.documentElement.style.setProperty('--win-left', '\(Int(winLeft.rounded()))px'); window.lumenibWinInset && window.lumenibWinInset()") }
            return
        }
        if action == "actionSheet" { presentActionSheet(body); return } // 피그마 Action Sheet → iPad 기본 액션시트 (72~)
        if action == "catManage" { presentCatManage(body); return } // 분류 편집 시트 (104~)
        if action == "catPopover" { presentCatPopover(body); return } // 노트 분류 새 분류 · 분류 편집 → iPad 기본 팝오버 (12/5)
        if action == "ctxMenu" { presentCtxMenu(body); return } // 길게 누른 분류 칩: iPad 기본 메뉴 (12/5)
        if action == "keepAwake" { UIApplication.shared.isIdleTimerDisabled = (body["value"] as? Bool) ?? false; return } // 노트 쓰는 동안 화면 켜 두기 (설정, 11/26)
        if action == "lassoMenu" { showLassoMenu(body); return }
        if action == "selXform" { noteInk.selTransform(ids: (body["ids"] as? [Any] ?? []).compactMap { ($0 as? NSNumber)?.intValue }, m: (body["m"] as? [Any])?.compactMap { ($0 as? NSNumber)?.doubleValue }); return }
        if action == "penSettings" { presentPenSettings(body); return }
        if action == "sizeSlider" { presentSizeSlider(body); return }
        if action == "slider" { showWebSlider(body); return }
        if action == "sliderRemove" { removeWebSlider(body["id"] as? String); return }
        if action == "inkDrawn" {
            if let t = (body["tok"] as? NSNumber)?.intValue { if let l = inkTok.removeValue(forKey: t) { inkOverlay.dropSoft(l, immediately: noteInkOn) }; return } // 그 번호의 획만
            if !tokWait { inkOverlay.dropOldestPending(immediately: noteInkOn) }; return
        } // 글씨 판이 있으면 같은 그림이라 바로 바꿔요 (겹쳐 진해지지 않게)
        if action == "inkConfig" {
            let c = WebInkConfig(body)
            inkConfig = c
            inkOverlay.config = c
            LumenPenLog.shared.on = c.penLog
            applyUIHoles()
            return
        }
        // 펜 입력 기록 (12/9 베타 점검): 개수 알려 주기 · 파일로 보내기 · 지우기
        if action == "penLog" {
            let op = body["op"] as? String ?? "count"
            if op == "clear" { LumenPenLog.shared.clear() }
            if op == "share" {
                let build = Bundle.main.infoDictionary?["CFBundleVersion"] as? String ?? "?"
                if let d = LumenPenLog.shared.json(build: build, screen: view.bounds.size) {
                    let f = DateFormatter(); f.dateFormat = "MMdd-HHmm"
                    let url = FileManager.default.temporaryDirectory.appendingPathComponent("lumenib-pen-\(f.string(from: Date())).json")
                    try? d.write(to: url)
                    let ac = UIActivityViewController(activityItems: [url], applicationActivities: nil)
                    ac.popoverPresentationController?.sourceView = view
                    ac.popoverPresentationController?.sourceRect = CGRect(x: view.bounds.midX, y: view.bounds.midY, width: 1, height: 1)
                    (presentedViewController ?? self).present(ac, animated: true)
                }
            }
            webView?.evaluateJavaScript("window.lumenibPenLog && window.lumenibPenLog(\(LumenPenLog.shared.strokes.count))")
            return
        }
        if action == "theme", let t = body["value"] as? String {
            let mode = (body["mode"] as? String) ?? t // 새 웹은 mode(system/light/dark)를 같이 보내요
            UserDefaults.standard.set(mode, forKey: "themeMode")
            applyTheme(mode)
            return
        }
        guard action == "openInk", presentedViewController == nil else { return }
        let vc = NativeInkViewController()
        vc.modalPresentationStyle = .fullScreen
        present(vc, animated: true)
    }

    private func sendToWeb(_ kind: String, _ action: String) {
        guard action != "ignore" else { return }
        // 펜 설정·굵기 창이 열린 채로 도구를 바꾸면 창은 닫아요
        closePanel()
        js("window.lumenibCloseMenus && window.lumenibCloseMenus()")
        let js = """
        (function (k, a) {
          if (window.lumenibPencil) return window.lumenibPencil(k, a);
          if (a !== 'undo') return;
          var b = document.querySelector('[data-act="undo"]');
          if (b && !b.disabled) b.click();
        })('\(kind)', '\(action)');
        """
        webView?.evaluateJavaScript(js, completionHandler: nil)
    }

    // iOS 17.4 이하
    func pencilInteractionDidTap(_ interaction: UIPencilInteraction) {
        sendToWeb("doubleTap", PencilAction.name(UIPencilInteraction.preferredTapAction))
    }

    // iOS 17.5 이상: 더블탭
    @available(iOS 17.5, *)
    func pencilInteraction(_ interaction: UIPencilInteraction, didReceiveTap tap: UIPencilInteraction.Tap) {
        sendToWeb("doubleTap", PencilAction.name(UIPencilInteraction.preferredTapAction))
    }

    // iOS 17.5 이상: Pencil Pro 스퀴즈 (꽉 쥐었다 놓을 때 한 번)
    @available(iOS 17.5, *)
    func pencilInteraction(_ interaction: UIPencilInteraction, didReceiveSqueeze squeeze: UIPencilInteraction.Squeeze) {
        guard squeeze.phase == .ended else { return }
        sendToWeb("squeeze", PencilAction.name(UIPencilInteraction.preferredSqueezeAction))
    }
}

/// iPad 설정의 펜슬 동작을 웹으로 넘길 이름으로
enum PencilAction {
    static func name(_ a: UIPencilPreferredAction) -> String {
        switch a {
        case .ignore: return "ignore"
        case .switchEraser: return "switchEraser"
        case .switchPrevious: return "switchPrevious"
        case .showColorPalette: return "showColorPalette"
        default: break
        }
        if #available(iOS 16.0, *), a == .showInkAttributes { return "showInkAttributes" }
        if #available(iOS 17.5, *) {
            if a == .showContextualPalette { return "showContextualPalette" }
            if a == .runSystemShortcut { return "ignore" } // 단축어는 iPad가 직접 실행
        }
        return "ignore"
    }
}

/// 애플펜슬 터치를 웹보다 먼저 가로채는 창.
/// 웹뷰 안의 제스처들이 펜슬 획을 중간에 끊어 버려서(점만 찍힘), 창 단계에서 받아 네이티브로 그려요.
final class InkWindow: UIWindow {
    private weak var tracked: UITouch?
    private var tap: (touch: UITouch, at: CGPoint, time: TimeInterval)?

    private var bridge: PencilBridgeViewController? { rootViewController as? PencilBridgeViewController }

    private func point(_ t: UITouch, in v: UIView) -> SIMD3<Double> {
        let p = t.preciseLocation(in: v)
        let f = t.maximumPossibleForce > 0 ? Double(t.force / t.maximumPossibleForce) : 0.5
        return SIMD3(Double(p.x), Double(p.y), min(1, max(0.05, f)))
    }

    // 펜슬 터치는 여기서 보고 네이티브로 그리지만, 이벤트 자체는 항상 웹에도 그대로 보내요.
    // (예전엔 웹에 안 보냈더니 웹이 터치 상태를 잘못 기억해서 손가락 확대·버튼이 멈췄어요.
    //  웹은 네이티브가 그리는 동안 진짜 펜슬 입력을 무시해요: js/ink.js accept)
    override func sendEvent(_ event: UIEvent) {
        // 펜 설정·굵기 창 밖을 누르면 창을 닫아요 (손가락·펜슬 모두)
        if event.type == .touches, let b = bridge, let f = b.panelFrameInWindow, let all = event.allTouches,
           let t = all.first(where: { $0.phase == .began && !f.contains($0.location(in: nil)) }) {
            b.closePanel(touchAt: t.location(in: nil))
        }
        // 안전장치: 펜슬로 쓰는 중이 아닌데 스크롤이 잠겨 있으면 풀어요 (페이지가 멈추거나 확대가 안 되던 것)
        if event.type == .touches, let b = bridge, let all = event.allTouches { b.touchesSeen(all, pencilActive: tracked != nil) }
        if event.type == .touches, tracked == nil, let b = bridge, !b.palmHolding, let all = event.allTouches, all.contains(where: { $0.phase == .began }) { b.unlockScrollsIfIdle() }
        if event.type == .touches, let b = bridge, let web = b.webView, let all = event.allTouches,
           let pencil = all.first(where: { $0.type == .pencil }) {
            if let t = tracked, t === pencil {
                switch pencil.phase {
                case .moved, .stationary:
                    b.inkMove((event.coalescedTouches(for: pencil) ?? [pencil]).map { point($0, in: web) },
                              (event.predictedTouches(for: pencil) ?? []).map { point($0, in: web) })
                case .ended:
                    b.inkMove([point(pencil, in: web)], [])
                    b.inkEnd(); tracked = nil
                case .cancelled:
                    b.inkCancel(); tracked = nil
                default: break
                }
            } else if pencil.phase == .began, tracked == nil, b.inkInputAllowed(pencil), b.inkShouldTake(pencil.location(in: web)) {
                tracked = pencil
                b.inkBegin(point(pencil, in: web))
            } else if pencil.phase == .began, tracked == nil, b.isTopBar(pencil.location(in: web)), web.hitTest(pencil.location(in: web), with: nil)?.isDescendant(of: web.scrollView) == true {
                // (앱이 얹은 창·슬라이더 위를 누른 건 제외)
                // 종이 밖(툴바 등)을 펜슬로 톡 누른 것: 웹킷이 가끔 이 탭을 웹에 안 넘기거나 늦게 넘겨서(올가미 직후 등),
                // 닿는 순간 앱이 직접 알려요. 툴바 도구·색·굵기는 이걸로 바로 바뀌고, 나머지는 뗄 때 웹이 못 받았으면 대신 눌러요
                let at = pencil.location(in: web)
                tap = (pencil, at, event.timestamp)
                web.evaluateJavaScript("window.lumenibTap && window.lumenibTap(\(at.x), \(at.y), 'down')", completionHandler: nil)
            } else if let t = tap, t.touch === pencil, pencil.phase == .ended {
                let p = pencil.location(in: web)
                tap = nil
                if hypot(p.x - t.at.x, p.y - t.at.y) < 12, event.timestamp - t.time < 0.5 {
                    // 웹이 이미 받았으면 웹 쪽에서 무시해요 (window.lumenibTap)
                    web.evaluateJavaScript("window.lumenibTap && window.lumenibTap(\(t.at.x), \(t.at.y), 'up')", completionHandler: nil)
                }
            } else if let t = tap, t.touch === pencil, pencil.phase == .cancelled { tap = nil }
        }
        super.sendEvent(event)
    }
}


// MARK: - Apple로 로그인 (11/26)
// 앱 안에서는 iPad 기본 Apple 로그인 창을 써요. 받은 identity token을 웹에 넘기면
// 웹이 Supabase signInWithIdToken(provider: apple)으로 로그인해요. nonce는 원래 값은 웹에, 해시는 Apple에.
extension PencilBridgeViewController: ASAuthorizationControllerDelegate, ASAuthorizationControllerPresentationContextProviding {
    private static var appleRawNonce: String?

    func startAppleSignIn() {
        let raw = Self.randomNonce()
        Self.appleRawNonce = raw
        let req = ASAuthorizationAppleIDProvider().createRequest()
        req.requestedScopes = [.fullName, .email]
        req.nonce = SHA256.hash(data: Data(raw.utf8)).map { String(format: "%02x", $0) }.joined()
        let c = ASAuthorizationController(authorizationRequests: [req])
        c.delegate = self
        c.presentationContextProvider = self
        c.performRequests()
    }

    public func presentationAnchor(for controller: ASAuthorizationController) -> ASPresentationAnchor {
        view.window ?? UIWindow()
    }

    public func authorizationController(controller: ASAuthorizationController, didCompleteWithAuthorization authorization: ASAuthorization) {
        guard let cred = authorization.credential as? ASAuthorizationAppleIDCredential,
              let tokData = cred.identityToken, let token = String(data: tokData, encoding: .utf8) else {
            sendApple(["error": "no_token"]); return
        }
        // 이름은 처음 로그인할 때만 와요. 한국식으로 성+이름
        let name = [cred.fullName?.familyName, cred.fullName?.givenName].compactMap { $0 }.joined()
        let code = cred.authorizationCode.flatMap { String(data: $0, encoding: .utf8) } ?? ""
        sendApple(["token": token, "nonce": Self.appleRawNonce ?? "", "name": name, "code": code])
    }

    public func authorizationController(controller: ASAuthorizationController, didCompleteWithError error: Error) {
        let canceled = (error as? ASAuthorizationError)?.code == .canceled
        sendApple(["error": canceled ? "cancel" : error.localizedDescription])
    }

    private func sendApple(_ d: [String: Any]) {
        guard let data = try? JSONSerialization.data(withJSONObject: d), let json = String(data: data, encoding: .utf8) else { return }
        webView?.evaluateJavaScript("window.lumenibApple && window.lumenibApple(\(json))", completionHandler: nil)
    }

    private static func randomNonce(_ length: Int = 32) -> String {
        let chars = Array("0123456789ABCDEFGHIJKLMNOPQRSTUVXYZabcdefghijklmnopqrstuvwxyz-._")
        var out = ""
        while out.count < length {
            var b: UInt8 = 0
            if SecRandomCopyBytes(kSecRandomDefault, 1, &b) == errSecSuccess, Int(b) < chars.count * (256 / chars.count) {
                out.append(chars[Int(b) % chars.count])
            }
        }
        return out
    }
}


// MARK: - 구글 등 OAuth 로그인 (11/26)
// 구글은 WKWebView 안 로그인을 막아요(disallowed_useragent). 시스템 로그인 창으로 열고,
// lumenib://auth 로 돌아온 주소(PKCE code)를 웹에 넘기면 웹이 Supabase 세션으로 바꿔요.
extension PencilBridgeViewController: ASWebAuthenticationPresentationContextProviding {
    private static var webAuthSession: ASWebAuthenticationSession?

    func startWebAuth(_ url: URL, scheme: String) {
        let session = ASWebAuthenticationSession(url: url, callbackURLScheme: scheme) { [weak self] callback, error in
            Self.webAuthSession = nil
            var d: [String: Any] = [:]
            if let callback = callback { d["url"] = callback.absoluteString }
            else if let e = error as? ASWebAuthenticationSessionError, e.code == .canceledLogin { d["error"] = "cancel" }
            else { d["error"] = error?.localizedDescription ?? "oauth" }
            guard let data = try? JSONSerialization.data(withJSONObject: d), let json = String(data: data, encoding: .utf8) else { return }
            DispatchQueue.main.async { self?.webView?.evaluateJavaScript("window.lumenibOAuth && window.lumenibOAuth(\(json))", completionHandler: nil) }
        }
        session.presentationContextProvider = self
        session.prefersEphemeralWebBrowserSession = false
        Self.webAuthSession = session
        session.start()
    }

    public func presentationAnchor(for session: ASWebAuthenticationSession) -> ASPresentationAnchor {
        view.window ?? UIWindow()
    }
}


// MARK: - 위 탭 바 · 설정 버튼 (iPad 기본 모양, 11/26)
// 웹은 탭 바 자리를 그대로 두고(안 보이게) 자리·글자·색을 보내요. 앱은 그 자리에 진짜 버튼과 유리 알약을 얹어요.
// 누르면 웹의 같은 버튼을 대신 눌러서, 화면 이동은 웹이 하던 그대로예요.
final class NativeTopBar: UIView {
    var onTap: ((String) -> Void)?
    var onSearch: ((String, Bool) -> Void)? // 검색창 글자 (입력 중 / 검색 누름)
    var onMenu: ((String) -> Void)? // iPad 기본 메뉴에서 고른 항목
    var onMenuShown: ((String, Bool) -> Void)? // 메뉴가 열릴 때 웹 단추를 숨기고, 닫히면 다시 보여요
    weak var snapSource: UIView? // 웹 화면 (메뉴 단추 모습을 찍어 와요)
    private var searchBox: UIView?
    private var searchField: UITextField?
    private let tabsBox = UIView()
    private let pill: UIView
    private var tabs: [(act: String, icon: String, btn: UIButton)] = []
    private var iconBtns: [String: UIButton] = [:] // 오른쪽 아이콘 버튼 (노트 쓰기 · 검색 · 설정)
    // 붙은 단추 묶음 (12/1 피그마 Top Bar: 휴지통 오른쪽 ⋯·×): 사진 앱처럼 iPad 시스템 내비게이션 바에 넣어요.
    // 시스템이 한 유리 알약으로 묶고, ⋯를 누르면 알약이 통째로 메뉴로 바뀌고, 액션시트도 그 단추에서 펼쳐져요
    private var groupBars: [String: UIView] = [:] // 묶음 내비게이션 화면의 뷰
    private var groupNavs: [String: UINavigationController] = [:]
    weak var hostVC: UIViewController?
    /// 확인 창을 띄울 화면: 단추가 든 내비게이션 화면 (사진 앱처럼 그 안에서 펼쳐지게, 82~)
    func presenter(for act: String) -> UIViewController? { itemGroup[act].flatMap { groupNavs[$0] } }
    private var groupBarItems: [String: [String: UIBarButtonItem]] = [:]
    private var groupHit: [String: CGRect] = [:]
    /// 액션시트를 띄울 기준 단추 (웹이 보낸 메뉴 이름)
    func anchorView(_ act: String) -> UIView? { iconBtns["styled:" + act] ?? iconBtns[act] }
    func anchorItem(_ act: String) -> UIBarButtonItem? { for d in groupBarItems.values { if let i = d[act] { return i } }; return nil }
    private(set) var itemRects: [String: CGRect] = [:] // 묶음 단추들의 웹 자리 (확인 창이 펼쳐지는 기준)
    private var itemGroup: [String: String] = [:]
    func groupRect(containing act: String) -> CGRect? {
        guard let g = itemGroup[act] else { return nil }
        let rs = itemGroup.filter { $0.value == g }.compactMap { itemRects[$0.key] }
        guard var u = rs.first else { return nil }
        for r in rs.dropFirst() { u = u.union(r) }
        return u
    }
    /// 확인 창이 떠 있는 동안 그 알약을 숨겨요 (알약이 창으로 바뀐 것처럼). 숨겼으면 true
    func setGroupHidden(containing act: String, _ hidden: Bool) -> Bool {
        guard let g = itemGroup[act], let bar = groupBars[g] else { return false }
        if hidden { bar.layer.removeAllAnimations(); bar.alpha = 0 } else { UIView.animate(withDuration: 0.2) { bar.alpha = 1 } } // 숨길 땐 바로 (메뉴가 접혀 돌아오는 알약이 안 보이게)
        return true
    }

    private func showGroupBar(_ g: String, _ list: [[String: Any]], _ r: CGRect) {
        // 시스템 바 하나만 얹어요. 진짜 내비게이션 화면에 넣어 봤지만(82~86) 확인 창 속도는 그대로였고,
        // 앱을 나갔다 오면 단추가 사라져서 되돌렸어요 (87~)
        let bar: UINavigationBar
        if let b = groupBars[g] as? UINavigationBar { bar = b } else {
            bar = UINavigationBar()
            let ap = UINavigationBarAppearance(); ap.configureWithTransparentBackground()
            bar.standardAppearance = ap; bar.compactAppearance = ap; bar.scrollEdgeAppearance = ap
            bar.items = [UINavigationItem(title: "")]
            addSubview(bar)
            groupBars[g] = bar
        }
        bar.tintColor = iconColor
        bar.overrideUserInterfaceStyle = overrideUserInterfaceStyle
        // 묶음 자리부터 오른쪽 끝까지: 단추는 시스템이 오른쪽 끝에 놓아요 (사진 앱과 같은 자리·간격)
        let x = max(0, r.minX - 24)
        bar.frame = CGRect(x: x, y: round(r.midY - 25), width: bounds.width - x, height: 50)
        groupHit[g] = r.insetBy(dx: -12, dy: -8)
        var items = groupBarItems[g] ?? [:]
        var ordered: [UIBarButtonItem] = []
        for it in list.reversed() { // 오른쪽 끝부터
            let act = it["act"] as? String ?? ""
            if let rr = Self.rect(it["rect"]) { itemRects[act] = rr }
            itemGroup[act] = g
            let item = items[act] ?? UIBarButtonItem()
            items[act] = item
            if (it["kind"] as? String) == "menu" {
                let st = it["style"] as? [String: Any]
                item.primaryAction = nil
                item.image = UIImage(systemName: (st?["icon"] as? String) ?? "ellipsis")
                let list = (it["items"] as? [[String: Any]]) ?? []
                item.menu = lumenibMenu(list) { [weak self] id in
                    if var sheet = list.first(where: { ($0["id"] as? String) == id })?["sheet"] as? [String: Any] {
                        sheet["anchor"] = act; sheet["confirm"] = id + "!" // '삭제'를 누르면 웹에 id! 로 알려요
                        self?.onSheet?(sheet) // 고르는 즉시 (0.3초 기다리면 너무 늦게 뜬다는 피드백, 77 → 78)
                    } else { self?.onMenu?(id) }
                }
            } else {
                let icon = it["icon"] as? String ?? ""
                let img = Self.icon(icon, 24) // 피그마 아이콘 그대로 (× = 피그마 close, 12/1)
                item.menu = nil
                item.primaryAction = UIAction(image: img) { [weak self] _ in self?.onTap?(act) }
            }
            item.accessibilityLabel = it["label"] as? String
            item.isEnabled = (it["disabled"] as? Bool) != true
            ordered.append(item)
        }
        groupBarItems[g] = items
        if bar.topItem?.rightBarButtonItems ?? [] != ordered { bar.topItem?.rightBarButtonItems = ordered }
    }
    private var active = ""
    private var primary = UIColor.label, secondary = UIColor.secondaryLabel, iconColor = UIColor.label
    private var lastKey = ""
    var onDimTap: (() -> Void)?
    var onCtl: ((String, Int) -> Void)? // 토글·세그먼트를 바꿨을 때 (68~)
    var onSheet: (([String: Any]) -> Void)? // 메뉴에서 고르면 바로 띄울 확인 창 (75~)
    // 설정 토글 · 노트/북마크 세그먼트: iPad 기본 컨트롤 (box = 스크롤 칸 크기로 자르는 틀, cap = 어두운 막이 뜰 때 컨트롤 위 같은 막)
    private var ctls: [String: (box: UIView, ctl: UIControl, cap: UIView)] = [:]
    private var dimColor: UIColor?
    // 바텀시트·확인 창이 떠 있을 때 헤더 위에 덮는 어두운 막 (웹 막과 같은 색, 누르면 웹 막을 누른 것처럼 닫혀요, 66~)
    private let dimView = UIView()
    // 헤더 사진 방식 (12/11 시제품): 웹이 헤더 사진을 깔았으면 앱 헤더(유리 탭·단추)를 숨겨요. 토글·세그먼트(창 안 컨트롤)는 그대로
    var snapHidden = false { didSet { if snapHidden != oldValue { applySnapHidden() } } }
    private var snapSaved: [ObjectIdentifier: (UIView, CGFloat)] = [:] // 숨기기 전 투명도 (다시 보일 때 그대로)
    func applySnapHidden() {
        if !snapHidden { for (_, (v, a)) in snapSaved { v.layer.removeAllAnimations(); v.alpha = a }; snapSaved = [:]; return }
        let keep = Set(ctls.values.map { ObjectIdentifier($0.box) })
        for v in subviews where v !== dimView && !keep.contains(ObjectIdentifier(v)) {
            let id = ObjectIdentifier(v)
            if snapSaved[id] == nil { snapSaved[id] = (v, v.alpha) }
            v.layer.removeAllAnimations(); v.alpha = 0
        }
    }

    @objc private func appActive() {
        for (_, v) in groupBars { // 앱으로 돌아오면 단추를 다시 넣어요
            guard let bar = v as? UINavigationBar else { continue }
            let items = bar.topItem?.rightBarButtonItems
            bar.topItem?.rightBarButtonItems = nil; bar.topItem?.rightBarButtonItems = items
            bar.isHidden = false; bar.setNeedsLayout()
        }
    }
    override init(frame: CGRect) {
        if #available(iOS 26.0, *) {
            let g = UIGlassEffect(style: .regular)
            g.isInteractive = true
            pill = UIVisualEffectView(effect: g)
        } else {
            pill = UIView()
        }
        super.init(frame: frame)
        NotificationCenter.default.addObserver(self, selector: #selector(appActive), name: UIApplication.didBecomeActiveNotification, object: nil)
        backgroundColor = .clear
        isHidden = true
        pill.isUserInteractionEnabled = false
        tabsBox.addSubview(pill)
        addSubview(tabsBox)
        dimView.isHidden = true
        dimStack.isUserInteractionEnabled = false; dimStack.alpha = 0
        dimStack.frame = dimView.bounds; dimStack.autoresizingMask = [.flexibleWidth, .flexibleHeight]
        dimView.addSubview(dimStack)
        dimView.addGestureRecognizer(UITapGestureRecognizer(target: self, action: #selector(dimTapped)))
        addSubview(dimView)
    }
    @objc private func dimTapped() { onDimTap?() }
    weak var webView: UIView?
    // 헤더 막이 웹 막을 매 화면 그대로 따라가요 (12/12). 웹은 창을 그리느라 막이 화면에 몇 화면 늦게 나와서(시뮬레이터: 열 때 5, 닫을 때 3),
    // 시간을 맞춰 따로 흐려지면 헤더 줄 아래에 경계선이 보였어요. 웹 막의 흐려짐은 앱 안의 층(투명도 움직임)으로 오니까 그 층의 지금 진하기를 그대로 써요.
    // 그 층이 아직 안 왔으면 웹 막도 아직 안 보이는 거라 기다려요. 한참(0.2초) 안 오면 예전처럼 혼자 흐려져요
    private var mirrorLink: CADisplayLink?
    private var mirrorTarget: CGFloat = 1
    private var mirrorStart: CFTimeInterval = 0
    private var mirrorSeen = false
    private var mirrorKey = ""
    private var mirrorAnim: UIViewPropertyAnimator?
    private weak var mirrorLayer: CALayer?
    // 창 위에 창이 또 뜨면(설정 시트 위 확인 창·가입 안내) 웹은 막이 한 장 더 생겨 흐려져요. 헤더도 같은 색 막을 한 장 더(dimStack) 겹치고,
    // 그 장이 웹 두 번째 막의 움직임을 그대로 따라가요 (12/12 민정님: 겹친 창에서 헤더 진하기가 따로 놀았어요). 진하기를 한 번에 바꾸면 웹과 몇 화면 어긋났어요
    private let dimStack = UIView()
    private var mirrorStack = false
    private var stackTarget: CGFloat = 0
    private func setDimAlpha(_ a: CGFloat) {
        if mirrorStack { dimStack.alpha = a; return }
        dimView.alpha = a; ctls.values.forEach { $0.cap.alpha = a }
    }
    private func startMirror(_ target: CGFloat, stack: Bool = false) {
        if mirrorLink != nil || mirrorAnim != nil, mirrorStack != stack { finishMirror(hide: false) } // 다른 쪽이 움직이던 중이면 끝 값으로
        mirrorAnim?.stopAnimation(true); mirrorAnim = nil
        mirrorStack = stack
        mirrorTarget = target; mirrorStart = CACurrentMediaTime(); mirrorSeen = false; mirrorLayer = nil
        if mirrorLink == nil { let l = CADisplayLink(target: self, selector: #selector(mirrorTick)); l.add(to: .main, forMode: .common); mirrorLink = l }
        // 화면 틱만 보면 웹 막 움직임을 한 화면 늦게 볼 때가 있어요. 웹 층이 바뀐 그 차례가 화면에 내보내지기 바로 전(CA 커밋 전)에도 봐요
        if mirrorObs == nil {
            let o = CFRunLoopObserverCreateWithHandler(nil, CFRunLoopActivity.beforeWaiting.rawValue, true, 1_999_000) { [weak self] _, _ in self?.mirrorTick() }
            CFRunLoopAddObserver(CFRunLoopGetMain(), o, .commonModes); mirrorObs = o
        }
        mirrorTick()
    }
    private var mirrorViews: [UIView] { mirrorStack ? [dimStack] : [dimView] + ctls.values.map({ $0.cap }) }
    private var mirrorObs: CFRunLoopObserver?
    private func stopMirror() {
        if let o = mirrorObs { CFRunLoopObserverInvalidate(o); mirrorObs = nil }
        mirrorLink?.invalidate(); mirrorLink = nil; mirrorLayer = nil; mirrorKey = ""
        for v in mirrorViews { v.layer.removeAnimation(forKey: "webDim") }
    }
    private func finishMirror(hide: Bool = true) {
        mirrorAnim?.stopAnimation(true); mirrorAnim = nil
        stopMirror(); setDimAlpha(mirrorTarget)
        if hide, !mirrorStack, mirrorTarget == 0 { dimView.isHidden = true; ctls.values.forEach { $0.cap.isHidden = true } }
    }
    @objc private func mirrorTick() {
        guard mirrorLink != nil else { return }
        if mirrorLayer?.superlayer == nil || mirrorLayer?.animationKeys()?.isEmpty != false { mirrorLayer = webView.flatMap { findDimLayer($0.layer, $0.bounds.size, 0) } }
        if let L = mirrorLayer {
            // 지금 진하기를 베끼면 한 화면 늦어서, 웹 층의 움직임(시작 시각·길이·곡선)을 그대로 복사해 붙여요: 같은 화면에서 같은 값
            let key = L.animationKeys()?.first { (L.animation(forKey: $0) as? CAPropertyAnimation)?.keyPath == "opacity" }
            if let key, let an = L.animation(forKey: key), mirrorKey != key || !mirrorSeen {
                mirrorKey = key
                CATransaction.begin(); CATransaction.setDisableActions(true)
                setDimAlpha(CGFloat(L.opacity))
                for v in mirrorViews { v.layer.add(an.copy() as! CAAnimation, forKey: "webDim") }
                CATransaction.commit()
            }
            mirrorSeen = true
            return
        }
        if mirrorSeen { finishMirror(); return } // 웹 막 움직임이 끝났어요
        if CACurrentMediaTime() - mirrorStart > 0.2 { // 웹 막 층을 못 찾으면 예전처럼 혼자 (CSS ease 0.15초)
            stopMirror()
            let t = mirrorTarget, st = mirrorStack
            let a = UIViewPropertyAnimator(duration: 0.15, controlPoint1: CGPoint(x: 0.25, y: 0.1), controlPoint2: CGPoint(x: 0.25, y: 1)) { self.setDimAlpha(t) }
            a.addCompletion { [weak self] _ in guard let self, !st, t == 0, self.dimView.alpha == 0 else { return }; self.dimView.isHidden = true; self.ctls.values.forEach { $0.cap.isHidden = true } }
            a.startAnimation(); mirrorAnim = a
        }
    }
    // 웹 화면 전체를 덮고 투명도가 움직이는 층 = 웹 막
    private func findDimLayer(_ l: CALayer, _ size: CGSize, _ depth: Int) -> CALayer? {
        if depth > 0, l.bounds.width >= size.width * 0.9, l.bounds.height >= size.height * 0.9,
           let keys = l.animationKeys(), keys.contains(where: { (l.animation(forKey: $0) as? CAPropertyAnimation)?.keyPath == "opacity" }) { return l }
        guard depth < 14 else { return nil }
        for c in l.sublayers ?? [] { if let f = findDimLayer(c, size, depth + 1) { return f } }
        return nil
    }

    private func setDim(_ css: String?, _ h: CGFloat, fade: Bool = false, base: String? = nil, stack: String? = nil) {
        bringSubviewToFront(dimView)
        guard let c = Self.cssColor(css), h > 0 else {
            guard !dimView.isHidden else { return }
            dimColor = nil
            if fade { startMirror(0) } // 웹 막이 흐려지며 닫히는 것과 같이 (겹친 장도 같이 흐려져요)
            else { stopMirror(); dimView.isHidden = true; dimView.alpha = 0; dimStack.alpha = 0; stackTarget = 0; ctls.values.forEach { $0.cap.isHidden = true; $0.cap.alpha = 0 } }
            return
        }
        let shown = !dimView.isHidden && dimView.alpha > 0, was = dimColor
        dimColor = c
        if let bc = Self.cssColor(base) { // 새 웹: 헤더 막 = 한 장 색 + 겹친 장(dimStack)
            dimView.backgroundColor = bc
            let sc = Self.cssColor(stack), t: CGFloat = sc == nil ? 0 : 1
            if let sc { dimStack.backgroundColor = sc }
            if !shown || dimView.isHidden { // 막이 처음 뜰 때 이미 겹쳐 있으면 같이 흐려져요
                if mirrorStack { finishMirror(hide: false) }
                dimStack.alpha = t
            } else if t != stackTarget {
                if t == 1 || fade { startMirror(t, stack: true) } // 웹 두 번째 막의 움직임을 따라가요
                else { if mirrorStack { stopMirror() }; dimStack.alpha = 0 } // 웹도 한 번에 사라졌어요
            }
            stackTarget = t
            if shown, let was, !was.isEqual(c) { // 컨트롤 위 막은 예전처럼
                UIViewPropertyAnimator(duration: 0.15, controlPoint1: CGPoint(x: 0.25, y: 0.1), controlPoint2: CGPoint(x: 0.25, y: 1)) {
                    self.ctls.values.forEach { if !$0.cap.isHidden { $0.cap.backgroundColor = c } }
                }.startAnimation()
            }
        } else if shown, let was, !was.isEqual(c) {
            // 막이 겹치거나 하나 닫혀 진하기만 바뀔 때도 웹 막처럼 0.15초에 걸쳐 바꿔요 (12/8: 한 번에 바뀌어 경계가 보였어요, 125~)
            dimStack.alpha = 0; stackTarget = 0
            UIViewPropertyAnimator(duration: 0.15, controlPoint1: CGPoint(x: 0.25, y: 0.1), controlPoint2: CGPoint(x: 0.25, y: 1)) {
                self.dimView.backgroundColor = c; self.ctls.values.forEach { if !$0.cap.isHidden { $0.cap.backgroundColor = c } }
            }.startAnimation()
        } else { dimView.backgroundColor = c; dimStack.alpha = 0; stackTarget = 0 }
        for e in ctls.values { if e.cap.isHidden { e.cap.backgroundColor = c; e.cap.alpha = dimView.isHidden ? 0 : dimView.alpha; e.cap.isHidden = false } else if !(shown && was != nil) { e.cap.backgroundColor = c } }
        dimView.frame = CGRect(x: 0, y: 0, width: bounds.width, height: h)
        dimView.autoresizingMask = [.flexibleWidth]
        if dimView.isHidden || dimView.alpha < 1 { // 닫히며 흐려지는 중에 다시 열려도 다시 진해지게
            if dimView.isHidden { dimView.alpha = 0; dimView.isHidden = false }
            startMirror(1)
        }
    }
    required init?(coder: NSCoder) { fatalError() }

    // 버튼이 없는 곳은 웹이 그대로 받아요
    override func hitTest(_ point: CGPoint, with event: UIEvent?) -> UIView? {
        let v = super.hitTest(point, with: event)
        if v === self || v === tabsBox { return nil }
        if let v, let (g, _) = groupBars.first(where: { v.isDescendant(of: $0.value) }) { return (groupHit[g]?.contains(point) ?? false) ? v : nil }
        if let v, ctls.values.contains(where: { $0.box === v }) { return nil } // 컨트롤 밖 빈 곳은 웹이 받아요
        return v
    }

    static func icon(_ name: String, _ size: CGFloat) -> UIImage? { icon(name, CGSize(width: size, height: size)) }
    static func icon(_ name: String, _ size: CGSize) -> UIImage? {
        guard let img = UIImage(named: "nav-\(name)") else { return nil }
        let r = UIGraphicsImageRenderer(size: size)
        return r.image { _ in img.draw(in: CGRect(origin: .zero, size: size)) }.withRenderingMode(.alwaysTemplate)
    }

    static func cssColor(_ s: String?) -> UIColor? {
        guard var s = s?.trimmingCharacters(in: .whitespaces), !s.isEmpty else { return nil }
        if s.hasPrefix("#") {
            s.removeFirst()
            if s.count == 3 { s = s.map { "\($0)\($0)" }.joined() }
            guard s.count == 6 || s.count == 8, let v = UInt64(s, radix: 16) else { return nil }
            let a = s.count == 8 ? CGFloat(v & 0xff) / 255 : 1
            let rgb = s.count == 8 ? v >> 8 : v
            return UIColor(red: CGFloat((rgb >> 16) & 0xff) / 255, green: CGFloat((rgb >> 8) & 0xff) / 255, blue: CGFloat(rgb & 0xff) / 255, alpha: a)
        }
        let n = s.components(separatedBy: CharacterSet(charactersIn: "0123456789.").inverted).compactMap { Double($0) }
        guard n.count >= 3 else { return nil }
        return UIColor(red: n[0] / 255, green: n[1] / 255, blue: n[2] / 255, alpha: n.count > 3 ? n[3] : 1)
    }

    private static func rect(_ a: Any?) -> CGRect? {
        guard let a = a as? [Any], a.count == 4 else { return nil }
        let v = a.map { ($0 as? NSNumber)?.doubleValue ?? 0 }
        return CGRect(x: v[0], y: v[1], width: v[2], height: v[3])
    }

    func update(_ b: [String: Any]) {
        guard (b["show"] as? Bool) == true else { isHidden = true; lastKey = ""; setDim(nil, 0); return }
        defer { setDim(b["dim"] as? String, CGFloat((b["dimH"] as? NSNumber)?.doubleValue ?? 0), fade: (b["dimFade"] as? Bool) ?? false, base: b["dimBase"] as? String, stack: b["dimStack"] as? String); if snapHidden { applySnapHidden() } }
        let box = Self.rect(b["box"]) ?? .zero // 탭 묶음이 없는 화면(노트 쓰기 · 본문 고르기)은 유리 버튼만 (48~)
        tabsBox.isHidden = box.width <= 0
        let dark = (b["dark"] as? Bool) ?? false
        overrideUserInterfaceStyle = dark ? .dark : .light
        let c = b["colors"] as? [String: Any] ?? [:]
        primary = Self.cssColor(c["primary"] as? String) ?? .label
        secondary = Self.cssColor(c["secondary"] as? String) ?? .secondaryLabel
        iconColor = Self.cssColor(c["icon"] as? String) ?? primary
        let pillColor = Self.cssColor(c["pill"] as? String) ?? .systemBackground
        let list = (b["tabs"] as? [[String: Any]]) ?? []
        let key = "\(list.map { ($0["act"] as? String ?? "") + ($0["label"] as? String ?? "") })\(dark)"
        if key != lastKey {
            tabs.forEach { $0.btn.removeFromSuperview() }
            tabs = list.map { t in
                let act = t["act"] as? String ?? "", btn = UIButton(type: .system)
                var cfg = UIButton.Configuration.plain()
                cfg.title = t["label"] as? String
                cfg.imagePadding = 6
                cfg.contentInsets = NSDirectionalEdgeInsets(top: 0, leading: 16, bottom: 0, trailing: 18)
                cfg.titleLineBreakMode = .byClipping
                cfg.titleTextAttributesTransformer = UIConfigurationTextAttributesTransformer { a in
                    var a = a; a.font = UIFont.systemFont(ofSize: 16, weight: .semibold); return a // 피그마 iPad 내비 글자 16 (11/27 다시)
                }
                btn.configuration = cfg
                btn.accessibilityLabel = t["label"] as? String
                btn.addAction(UIAction { [weak self] _ in self?.select(act, animated: true); self?.onTap?(act) }, for: .touchUpInside)
                tabsBox.addSubview(btn)
                return (act, t["icon"] as? String ?? "", btn)
            }
            lastKey = key
        }
        var x: CGFloat = 0
        for t in tabs where box.width > 0 {
            var cfg = t.btn.configuration ?? .plain()
            if cfg.image == nil { cfg.image = Self.icon("\(t.icon)-fill", 20); t.btn.configuration = cfg }
            // 피그마 iPad 내비(11/27): 탭 칸 높이 44 (웹 탭 칸 38의 가운데에 맞춰 위아래로 3씩)
            let w = ceil(t.btn.sizeThatFits(CGSize(width: 400, height: 44)).width)
            t.btn.frame = CGRect(x: x, y: 0, width: w, height: 44)
            x += w + 2
        }
        let total = max(0, x - 2)
        tabsBox.frame = CGRect(x: round(box.midX - total / 2), y: round(box.midY - 22), width: total, height: 44)
        if #available(iOS 26.0, *), let v = pill as? UIVisualEffectView {
            v.cornerConfiguration = .capsule() // 설정 버튼과 같은 맑은 유리 (색을 입히면 흰 알약처럼 보여서 안 입혀요, 45 피드백)
        } else {
            pill.backgroundColor = pillColor
        }
        // 오른쪽 아이콘 버튼: 웹이 보낸 것만 (노트 탭 = 노트 쓰기 · 검색 · 설정, 북마크 = 검색 · 설정, 홈·성경 = 설정)
        var icons = (b["icons"] as? [[String: Any]]) ?? []
        if icons.isEmpty, let g = b["gear"] { icons = [["act": "settings", "icon": "settings", "rect": g, "label": "설정"]] } // 예전 웹
        var seen = Set<String>()
        var hasField = false
        var groups: [String: (rect: CGRect, list: [[String: Any]])] = [:]
        for it in icons {
            if let g = it["group"] as? String, let r = Self.rect(it["rect"]) {
                let cur = groups[g]
                groups[g] = (cur.map { $0.rect.union(r) } ?? r, (cur?.list ?? []) + [it])
                continue
            }
            guard let act = it["act"] as? String, let r = Self.rect(it["rect"]) else { continue }
            if (it["kind"] as? String) == "field" { hasField = true; showSearchField(it, r); continue }
            seen.insert(act)
            if let k = it["kind"] as? String, k == "switch" || k == "segment" { showCtl(act, k, it, r); continue }
            if (it["kind"] as? String) == "menu" { if it["style"] != nil { seen.insert("styled:" + act) }; showMenuButton(act, it, r); continue }
            let btn: UIButton
            if let e = iconBtns[act] { btn = e } else {
                btn = UIButton(type: .system)
                btn.addAction(UIAction { [weak self] _ in self?.onTap?(act) }, for: .touchUpInside)
                addSubview(btn)
                iconBtns[act] = btn
            }
            btn.accessibilityLabel = it["label"] as? String
            btn.isHidden = false
            btn.frame = r
            let iconName = it["icon"] as? String ?? "", text = it["text"] as? String ?? ""
            let iw = CGFloat((it["iw"] as? NSNumber)?.doubleValue ?? 24), ih = CGFloat((it["ih"] as? NSNumber)?.doubleValue ?? iw)
            let img = iconName.isEmpty ? nil : Self.icon(iconName, CGSize(width: iw, height: ih))
            var cfg: UIButton.Configuration
            if #available(iOS 26.0, *), it["group"] == nil { cfg = .glass(); cfg.cornerStyle = .capsule } else { cfg = .plain() }
            cfg.image = img
            cfg.baseForegroundColor = text.isEmpty ? iconColor : primary
            if !text.isEmpty { // 글자 유리 버튼 (완료 · 〈 홈)
                cfg.title = text
                cfg.imagePadding = 6
                // 피그마 iPad 헤더(11/27): 글자 유리 버튼 높이 44, 좌우 16, 글자 17 SemiBold
                cfg.contentInsets = NSDirectionalEdgeInsets(top: 0, leading: 16, bottom: 0, trailing: 16)
                cfg.titleLineBreakMode = .byClipping
                cfg.titleTextAttributesTransformer = UIConfigurationTextAttributesTransformer { a in
                    var a = a; a.font = UIFont.systemFont(ofSize: 17, weight: .semibold); return a
                }
            }
            btn.configuration = cfg
        }
        for (act, btn) in iconBtns where !seen.contains(act) { btn.isHidden = true }
        for (g, v) in groupBars where groups[g] == nil {
            if let nav = groupNavs[g] { nav.willMove(toParent: nil); nav.view.removeFromSuperview(); nav.removeFromParent() } else { v.removeFromSuperview() }
            groupBars[g] = nil; groupNavs[g] = nil; groupBarItems[g] = nil; groupHit[g] = nil
        }
        for (g, v) in groups { showGroupBar(g, v.list, v.rect) }
        for (act, e) in ctls where !seen.contains(act) { e.box.removeFromSuperview(); ctls[act] = nil }
        if !hasField { searchField?.resignFirstResponder(); searchBox?.removeFromSuperview(); searchBox = nil; searchField = nil }
        let was = isHidden
        isHidden = false
        if box.width <= 0 { pill.isHidden = true; active = ""; return }
        select((list.first { ($0["on"] as? Bool) == true }?["act"] as? String) ?? "", animated: !was && !active.isEmpty)
    }

    // 웹 토글·세그먼트 자리에 iPad 기본 UISwitch · UISegmentedControl (68~, 11/28 민정님)
    private func showCtl(_ act: String, _ kind: String, _ it: [String: Any], _ r: CGRect) {
        if let e = ctls[act], (kind == "switch") != (e.ctl is UISwitch) { e.box.removeFromSuperview(); ctls[act] = nil }
        if ctls[act] == nil {
            let box = UIView(); box.clipsToBounds = true
            let ctl: UIControl
            if kind == "switch" {
                let sw = UISwitch()
                sw.addAction(UIAction { [weak self, weak sw] _ in self?.onCtl?(act, (sw?.isOn ?? false) ? 1 : 0) }, for: .valueChanged)
                ctl = sw
            } else {
                let sg = UISegmentedControl()
                sg.addAction(UIAction { [weak self, weak sg] _ in self?.onCtl?(act, sg?.selectedSegmentIndex ?? 0) }, for: .valueChanged)
                ctl = sg
            }
            let cap = UIView(); cap.isUserInteractionEnabled = false; cap.isHidden = true; cap.alpha = 0
            box.addSubview(ctl); box.addSubview(cap)
            insertSubview(box, belowSubview: dimView)
            ctls[act] = (box, ctl, cap)
        }
        guard let e = ctls[act] else { return }
        let clip = Self.rect(it["clip"]) ?? bounds
        e.box.frame = clip
        let f = r.offsetBy(dx: -clip.minX, dy: -clip.minY)
        if let sw = e.ctl as? UISwitch {
            sw.onTintColor = Self.cssColor(it["onColor"] as? String)
            sw.thumbTintColor = Self.cssColor(it["thumb"] as? String)
            let on = (it["on"] as? Bool) ?? false
            if sw.isOn != on { sw.setOn(on, animated: true) }
            sw.sizeToFit()
            sw.center = CGPoint(x: f.midX, y: f.midY)
        } else if let sg = e.ctl as? UISegmentedControl {
            let items = it["items"] as? [String] ?? []
            if (0..<sg.numberOfSegments).map({ sg.titleForSegment(at: $0) ?? "" }) != items {
                sg.removeAllSegments()
                for (i, t) in items.enumerated() { sg.insertSegment(withTitle: t, at: i, animated: false) }
            }
            let sel = (it["sel"] as? NSNumber)?.intValue ?? -1
            if sg.selectedSegmentIndex != sel { sg.selectedSegmentIndex = sel < 0 ? UISegmentedControl.noSegment : sel }
            let enabled = (it["enabled"] as? Bool) ?? true
            sg.isEnabled = enabled
            sg.alpha = enabled ? 1 : 0.4
            let fs = CGFloat((it["fs"] as? NSNumber)?.doubleValue ?? 15)
            var normal: [NSAttributedString.Key: Any] = [.font: UIFont.systemFont(ofSize: fs, weight: .regular)]
            var selected: [NSAttributedString.Key: Any] = [.font: UIFont.systemFont(ofSize: fs, weight: .semibold)]
            if let c = Self.cssColor(it["fg"] as? String) { normal[.foregroundColor] = c }
            if let c = Self.cssColor(it["selFg"] as? String) { selected[.foregroundColor] = c }
            sg.setTitleTextAttributes(normal, for: .normal)
            sg.setTitleTextAttributes(selected, for: .selected)
            sg.frame = f
        }
        // 어두운 막이 떠 있으면 컨트롤 위에도 같은 막 (컨트롤 모양대로 둥글게)
        let cf = e.ctl.frame
        e.cap.frame = cf
        e.cap.layer.cornerRadius = cf.height / 2
        if let c = dimColor { e.cap.backgroundColor = c; e.cap.isHidden = false; e.cap.alpha = dimView.alpha }
    }

    // 웹 단추 자리에 투명한 단추를 얹고, 누르면 iPad 기본 메뉴(UIMenu)가 떠요. 웹 단추 모양은 그대로 보여요 (11/27)
    private func showMenuButton(_ act: String, _ it: [String: Any], _ r: CGRect) {
        if let st = it["style"] as? [String: Any] { showStyledMenuButton(act, it, st, r); return }
        let btn: UIButton
        if let e = iconBtns[act] { btn = e } else {
            let mb = MenuButton(type: .custom)
            mb.backgroundColor = .clear
            mb.showsMenuAsPrimaryAction = true
            mb.adjustsImageWhenHighlighted = false
            // 누르는 순간 웹 단추 모습을 찍어 이 단추에 입혀요: iPad가 이 단추에서 메뉴를 펼치고(단추는 사라지고) 닫으면 다시 접어 넣어요 (11/27)
            mb.addAction(UIAction { [weak self, weak mb] _ in
                // 화면 전체를 그림으로 그리면 느려서(53), 그 자리만 화면에서 바로 떠 온 가벼운 복사 뷰를 얹어요 (54)
                guard let self, let mb, let src = self.snapSource else { return }
                mb.snap?.removeFromSuperview()
                let rr = mb.convert(mb.bounds, to: src)
                if let v = src.resizableSnapshotView(from: rr, afterScreenUpdates: false, withCapInsets: .zero) {
                    v.frame = mb.bounds; v.isUserInteractionEnabled = false
                    mb.addSubview(v); mb.snap = v
                }
            }, for: .touchDown)
            mb.onShown = { [weak self, weak mb] open in
                self?.onMenuShown?(act, open)
                if !open { mb?.snap?.removeFromSuperview(); mb?.snap = nil }
            }
            btn = mb
            addSubview(btn)
            iconBtns[act] = btn
        }
        btn.isHidden = false
        btn.frame = r
        btn.accessibilityLabel = it["label"] as? String
        let items = (it["items"] as? [[String: Any]]) ?? []
        btn.menu = lumenibMenu(items) { [weak self] id in
            if id.hasPrefix("sort:") { DispatchQueue.main.asyncAfter(deadline: .now() + 0.25) { self?.onMenu?(id) } } // 메뉴가 단추로 접히는 동안 글자가 바뀌지 않게 (54)
            else { self?.onMenu?(id) } // 사진 고르기 등은 바로 (53에선 메뉴가 완전히 끝날 때까지 기다려 느렸어요)
        }
    }

    // 메뉴 단추를 앱이 직접 그려요 (55~): 웹 단추와 같은 글자·색·모양으로. 웹 단추는 숨겨 두고(늘), 덮어씌우거나 찍지 않아요.
    // 그래서 iPad가 이 진짜 단추에서 메뉴를 펼치고 접고, 깜빡이거나 겹쳐 보이지 않아요 (54 피드백: 사진 창 닫을 때 깜빡임, 정렬 화살표 두 개)
    private func showStyledMenuButton(_ act: String, _ it: [String: Any], _ st: [String: Any], _ r: CGRect) {
        let key = "styled:" + act
        let btn: UIButton
        if let e = iconBtns[key] { btn = e } else {
            btn = StyledMenuButton(type: .system)
            btn.showsMenuAsPrimaryAction = true
            addSubview(btn)
            iconBtns[key] = btn
        }
        btn.isHidden = false
        btn.frame = r
        btn.accessibilityLabel = it["label"] as? String
        let disabled = (it["disabled"] as? Bool) == true
        btn.isEnabled = !disabled
        btn.alpha = disabled ? 0.4 : 1
        let num = { (k: String, d: Double) -> CGFloat in CGFloat((st[k] as? NSNumber)?.doubleValue ?? d) }
        let fg = Self.cssColor(st["fg"] as? String) ?? primary
        let iconName = st["icon"] as? String // 아이콘 단추(⋯, 12/1~)
        let glass = (st["glass"] as? Bool) == true && it["group"] == nil // 묶음이면 뒤 알약이 유리
        var cfg: UIButton.Configuration
        if glass, #available(iOS 26.0, *) { cfg = .glass(); cfg.cornerStyle = .capsule } else { cfg = .plain() }
        cfg.title = (st["text"] as? String).flatMap { $0.isEmpty ? nil : $0 }
        cfg.baseForegroundColor = fg
        if let iconName {
            cfg.image = UIImage(systemName: iconName, withConfiguration: UIImage.SymbolConfiguration(pointSize: 17, weight: .regular))
            cfg.baseForegroundColor = Self.cssColor(st["iconColor"] as? String) ?? fg
        }
        (btn as? StyledMenuButton)?.radius = min(num("radius", 0), r.height / 2)
        if !glass && it["group"] == nil {
            let bg = Self.cssColor(st["bg"] as? String)
            var bgc = UIBackgroundConfiguration.clear()
            if let bg, bg.cgColor.alpha > 0.01 { bgc.backgroundColor = bg }
            if let bc = Self.cssColor(st["border"] as? String) { bgc.strokeColor = bc; bgc.strokeWidth = 1 } // 테두리 원 (⋯ 단추)
            bgc.cornerRadius = min(num("radius", 0), r.height / 2)
            cfg.background = bgc
        }
        cfg.contentInsets = NSDirectionalEdgeInsets(top: 0, leading: num("pl", 8), bottom: 0, trailing: num("pr", 8))
        let fs = num("fs", 15), fw = num("fw", 600)
        let weight: UIFont.Weight = fw >= 700 ? .bold : fw >= 600 ? .semibold : fw >= 500 ? .medium : .regular
        cfg.titleTextAttributesTransformer = UIConfigurationTextAttributesTransformer { a in var a = a; a.font = .systemFont(ofSize: fs, weight: weight); return a }
        cfg.titleLineBreakMode = .byClipping
        if (st["chevron"] as? Bool) == true {
            cfg.image = UIImage(systemName: "chevron.down", withConfiguration: UIImage.SymbolConfiguration(pointSize: fs * 0.62, weight: .semibold))
            cfg.imagePlacement = .trailing; cfg.imagePadding = 4
        }
        btn.configuration = cfg
        // 글꼴 폭이 웹과 조금 달라서, 글자가 잘리지 않게 앱이 잰 폭을 쓰고 웹 단추 가운데에 맞춰요
        let w = iconName != nil ? r.width : max(r.width, ceil(btn.sizeThatFits(CGSize(width: 600, height: r.height)).width))
        btn.frame = CGRect(x: round(r.midX - w / 2), y: r.minY, width: w, height: r.height)
        let items = (it["items"] as? [[String: Any]]) ?? []
        btn.menu = lumenibMenu(items) { [weak self, weak btn] id in
            // 사진 창·액션시트는 메뉴가 단추로 다 돌아온 뒤에 띄워요. 바로 띄우면 단추가 메뉴로 떠오른 상태(글자 숨김)로 멈춰 있었어요 (57)
            if id.hasPrefix("photo-"), let sb = btn as? StyledMenuButton { sb.afterClose { self?.onMenu?(id) } }
            else { self?.onMenu?(id) }
        }
    }

    // 검색 줄 (피그마 Top Bar · 검색 iOS, 11/26): 유리 캡슐 안에 iPad 기본 글자 칸. 글자는 웹에 넘겨 결과를 그려요
    private func showSearchField(_ it: [String: Any], _ r: CGRect) {
        let fresh = searchBox == nil
        if fresh {
            let box: UIView
            if #available(iOS 26.0, *) {
                let g = UIGlassEffect(style: .regular); g.isInteractive = false
                let v = UIVisualEffectView(effect: g); v.cornerConfiguration = .capsule(); box = v
            } else {
                let v = UIVisualEffectView(effect: UIBlurEffect(style: .systemThinMaterial)); v.clipsToBounds = true; box = v
            }
            let icon = UIImageView(image: Self.icon("search", 20)); icon.tag = 1
            let tf = UITextField()
            tf.font = .systemFont(ofSize: 16)
            tf.clearButtonMode = .whileEditing
            tf.returnKeyType = .search
            tf.autocorrectionType = .no
            tf.autocapitalizationType = .none
            tf.addAction(UIAction { [weak self, weak tf] _ in self?.onSearch?(tf?.text ?? "", false) }, for: .editingChanged)
            tf.addAction(UIAction { [weak self, weak tf] _ in tf?.resignFirstResponder(); self?.onSearch?(tf?.text ?? "", true) }, for: .editingDidEndOnExit)
            let content = (box as? UIVisualEffectView)?.contentView ?? box
            content.addSubview(icon); content.addSubview(tf)
            addSubview(box)
            searchBox = box; searchField = tf
        }
        guard let box = searchBox, let tf = searchField else { return }
        box.frame = r
        if #unavailable(iOS 26.0) { box.layer.cornerRadius = r.height / 2 }
        let content = (box as? UIVisualEffectView)?.contentView ?? box
        if let icon = content.viewWithTag(1) as? UIImageView { icon.frame = CGRect(x: 12, y: (r.height - 20) / 2, width: 20, height: 20); icon.tintColor = Self.cssColor(it["iconColor"] as? String) ?? secondary }
        tf.frame = CGRect(x: 40, y: 0, width: r.width - 40 - 10, height: r.height)
        tf.textColor = primary
        let ph = it["placeholder"] as? String ?? ""
        tf.attributedPlaceholder = NSAttributedString(string: ph, attributes: [.foregroundColor: Self.cssColor(it["phColor"] as? String) ?? UIColor.tertiaryLabel])
        let v = it["value"] as? String ?? ""
        if tf.text != v && tf.markedTextRange == nil { tf.text = v }
        if fresh && (it["focus"] as? Bool) == true { DispatchQueue.main.async { tf.becomeFirstResponder() } }
    }

    private func select(_ act: String, animated: Bool) {
        let changed = act != active
        active = act
        for t in tabs {
            let on = t.act == act
            var cfg = t.btn.configuration ?? .plain()
            cfg.image = Self.icon(on ? "\(t.icon)-fill" : t.icon, 20)
            cfg.baseForegroundColor = on ? primary : secondary
            t.btn.configuration = cfg
        }
        guard let target = tabs.first(where: { $0.act == act })?.btn else { pill.isHidden = true; return }
        // 고른 탭 유리 알약은 높이 44 (탭 칸 38보다 위아래 3씩 큼, 피그마 iPad 헤더 11/27)
        let f = target.frame.insetBy(dx: 0, dy: -max(0, (44 - target.frame.height) / 2))
        let place = { self.pill.frame = f; if #unavailable(iOS 26.0) { self.pill.layer.cornerRadius = f.height / 2 } }
        if pill.isHidden || !animated || !changed { pill.isHidden = false; UIView.performWithoutAnimation(place); return }
        UIView.animate(withDuration: 0.45, delay: 0, usingSpringWithDamping: 0.78, initialSpringVelocity: 0.4, options: [.allowUserInteraction, .beginFromCurrentState], animations: place)
    }
}


// MARK: - iPad 기본 메뉴에서 고른 것 · 사진 고르기 (11/27)
// 사진 바꾸기: 보관함은 iPad 기본 사진 고르기 창(PHPicker), 사진 찍기는 기본 카메라. 고른 사진은 정사각형 512 JPEG로 웹에 넘겨요
extension PencilBridgeViewController: PHPickerViewControllerDelegate, UIImagePickerControllerDelegate, UINavigationControllerDelegate {
    // 웹 단추 자리에서 뜨는 iPad 기본 액션시트 (12/1 피그마 Action Sheet: 안내 문장 + 단추). 고르면 웹에 알려요
    // 확인 창: iPad 기본 액션시트, 사진 앱처럼 ⋯ 시스템 바 단추에서 펼쳐져요 (12/4 민정님: 기본 기능으로)
    // 우리 앱에선 다 뜨기까지 1초 넘게 걸려 그동안 바깥 터치가 안 됐어요(79). 어디서 시간이 드는지 재요:
    //  대기 = 띄우라고 한 때 → 실제로 뜨기 시작한 때 (메뉴가 접히길 기다리는 시간) · 움직임 = 뜨기 시작 → 다 뜸
    //  (웹 없는 빈 화면, 앱이 그린 창, 팝오버 등 여러 방식을 시험해 봤지만(82~89) 이 기본 창으로 정했어요. 12/4 민정님)
    private func presentActionSheet(_ b: [String: Any]) {
        guard let web = webView else { return }
        let variant = "morph"
        let msg = (b["message"] as? String) ?? ""
        let ac = TimedAlert(title: nil, message: msg.isEmpty ? nil : msg, preferredStyle: .actionSheet)
        let confirm = b["confirm"] as? String
        // 기본 창이 뜨는 동안 ⋯가 든 알약은 숨겨요: 사진 앱처럼 알약이 창으로 바뀐 것처럼 보이게 (89~ 민정님)
        let anchorId = (b["anchor"] as? String) ?? ""
        let pillHidden = !anchorId.isEmpty && topBar.setGroupHidden(containing: anchorId, true)
        let topBar = self.topBar
        let srcView = b["sourceView"] as? UIView
        let cleanup = {
            if pillHidden { _ = topBar.setGroupHidden(containing: anchorId, false) }
            // 기준 뷰는 창이 다 사라진 뒤에 치워요 (사라지는 중에 치우면 애니메이션이 어긋나요)
            if let srcView { DispatchQueue.main.asyncAfter(deadline: .now() + 0.8) { srcView.removeFromSuperview() } }
        }
        for btn in (b["buttons"] as? [[String: Any]]) ?? [] {
            let id = btn["id"] as? String ?? ""
            let style: UIAlertAction.Style = (btn["danger"] as? Bool) == true ? .destructive : .default
            ac.addAction(UIAlertAction(title: btn["title"] as? String ?? "", style: style) { [weak self] _ in
                cleanup()
                if let confirm { self?.js("window.lumenibMenuPick && window.lumenibMenuPick('\(confirm)')") }
                else { self?.js("window.lumenibSheetPick && window.lumenibSheetPick('\(id)')") }
            })
        }
        // iPad 창 바깥을 눌러 닫으면 '취소' (창에는 안 보여요)
        let cancelled = { [weak self] in cleanup(); self?.js("window.lumenibSheetPick && window.lumenibSheetPick('')") }
        ac.addAction(UIAlertAction(title: "취소", style: .cancel) { _ in cancelled() })
        if let pop = ac.popoverPresentationController {
            if let v = srcView {
                pop.sourceItem = v // 분류 칩: 칩 모습을 찍은 뷰에서 펼쳐지고 그 자리로 접혀요 (99 → 100)
            } else if let id = b["anchor"] as? String, !id.isEmpty, let item = topBar.anchorItem(id) {
                pop.sourceItem = item // 사진 앱처럼 시스템 바 단추에서 펼쳐져요
            } else if let id = b["anchor"] as? String, !id.isEmpty, let v = topBar.anchorView(id), !v.isHidden {
                pop.sourceItem = v
            } else {
                pop.sourceView = web
                if let a = b["rect"] as? [Any], a.count == 4 {
                    let v = a.map { CGFloat(($0 as? NSNumber)?.doubleValue ?? 0) }
                    pop.sourceRect = CGRect(x: v[0], y: v[1], width: v[2], height: v[3])
                }
            }
            pop.permittedArrowDirections = []
        }
        ac.t0 = CACurrentMediaTime()
        let presenter = ((b["anchor"] as? String).flatMap { topBar.presenter(for: $0) }) ?? self // 단추가 든 내비게이션 화면에서 띄워요 (82~)
        presenter.present(ac, animated: true) { [weak self, weak ac] in
            guard let ac else { return }
            let now = CACurrentMediaTime()
            let wait = Int(((ac.tWill ?? now) - ac.t0) * 1000), anim = Int((now - (ac.tWill ?? ac.t0)) * 1000)
            self?.js("window.lumenibPerf && window.lumenibPerf('sheet', \(wait + anim), '\(variant)', \(wait), \(anim))")
        }
    }

    func menuPicked(_ id: String) {
        switch id {
        case "photo-lib":
            var cfg = PHPickerConfiguration(photoLibrary: .shared())
            cfg.filter = .images; cfg.selectionLimit = 1
            let vc = PHPickerViewController(configuration: cfg)
            vc.delegate = self
            present(vc, animated: true)
        case "photo-cam":
            guard UIImagePickerController.isSourceTypeAvailable(.camera) else { return }
            let vc = UIImagePickerController()
            vc.sourceType = .camera; vc.cameraDevice = .front; vc.delegate = self
            vc.modalPresentationStyle = .fullScreen
            present(vc, animated: true)
        default:
            js("window.lumenibMenuPick && window.lumenibMenuPick('\(id)')")
        }
    }

    public func picker(_ picker: PHPickerViewController, didFinishPicking results: [PHPickerResult]) {
        picker.dismiss(animated: true)
        guard let p = results.first?.itemProvider, p.canLoadObject(ofClass: UIImage.self) else { return }
        js("window.lumenibPhotoBusy && window.lumenibPhotoBusy()")
        p.loadObject(ofClass: UIImage.self) { [weak self] obj, _ in
            guard let img = obj as? UIImage else { return }
            DispatchQueue.main.async { self?.sendPhoto(img) }
        }
    }

    public func imagePickerController(_ picker: UIImagePickerController, didFinishPickingMediaWithInfo info: [UIImagePickerController.InfoKey: Any]) {
        picker.dismiss(animated: true)
        if let img = info[.originalImage] as? UIImage { sendPhoto(img) }
    }
    public func imagePickerControllerDidCancel(_ picker: UIImagePickerController) { picker.dismiss(animated: true) }

    private func sendPhoto(_ img: UIImage) {
        let n: CGFloat = 512
        let w = img.size.width, h = img.size.height, side = min(w, h)
        guard side > 0 else { return }
        let fmt = UIGraphicsImageRendererFormat(); fmt.scale = 1
        let out = UIGraphicsImageRenderer(size: CGSize(width: n, height: n), format: fmt).image { _ in
            let k = n / side
            img.draw(in: CGRect(x: -(w - side) / 2 * k, y: -(h - side) / 2 * k, width: w * k, height: h * k))
        }
        guard let data = out.jpegData(compressionQuality: 0.85) else { return }
        js("window.lumenibPhoto && window.lumenibPhoto('data:image/jpeg;base64,\(data.base64EncodedString())')")
    }
}


// 웹 단추 위에 얹는 iPad 기본 메뉴 단추: 메뉴가 열리고 닫히는 때를 알려요 (11/27)
final class MenuButton: UIButton {
    static var openCount = 0 // 지금 떠 있는(닫히는 중 포함) 기본 메뉴 수: 그동안 펜슬은 필기 안 해요
    private var counted = false
    var onShown: ((Bool) -> Void)?
    var snap: UIView? // 누르는 순간 떠 온 웹 단추 모습
    override func contextMenuInteraction(_ interaction: UIContextMenuInteraction, willDisplayMenuFor configuration: UIContextMenuConfiguration, animator: UIContextMenuInteractionAnimating?) {
        super.contextMenuInteraction(interaction, willDisplayMenuFor: configuration, animator: animator)
        if !counted { counted = true; Self.openCount += 1 }
        onShown?(true)
    }
    override func contextMenuInteraction(_ interaction: UIContextMenuInteraction, willEndFor configuration: UIContextMenuConfiguration, animator: UIContextMenuInteractionAnimating?) {
        super.contextMenuInteraction(interaction, willEndFor: configuration, animator: animator)
        let done = { [weak self] in
            if let self, self.counted { self.counted = false; Self.openCount = max(0, Self.openCount - 1) }
            self?.onShown?(false)
        }
        if let animator { animator.addCompletion { done() } } else { done() }
    }
}


// 앱이 그리는 메뉴 단추 (56~): 메뉴가 열릴 때 단추 전체(바탕 포함)가 메뉴로 떠오르고, 닫히면 다시 단추로 돌아와요.
// 기본은 글자만 떠올라서, 검은 바탕 단추(사진 바꾸기)는 바탕만 남고 글자가 사라져 보였어요 (11/27)
// 웹이 보낸 메뉴 항목으로 iPad 기본 메뉴를 만들어요 (12/1): { divider } 사이를 한 묶음으로(구분선), danger = 빨강, sf = 기호, on = 체크
func lumenibMenu(_ items: [[String: Any]], _ pick: @escaping (String) -> Void) -> UIMenu {
    var groups: [[UIMenuElement]] = [[]]
    for m in items {
        if (m["divider"] as? Bool) == true { groups.append([]); continue }
        let id = m["id"] as? String ?? ""
        let img = (m["sf"] as? String).flatMap { UIImage(systemName: $0) }
        let a = UIAction(title: m["title"] as? String ?? "", image: img) { _ in pick(id) }
        if (m["danger"] as? Bool) == true { a.attributes = .destructive }
        if (m["on"] as? Bool) == true { a.state = .on }
        groups[groups.count - 1].append(a)
    }
    groups = groups.filter { !$0.isEmpty }
    if groups.count <= 1 { return UIMenu(children: groups.first ?? []) }
    return UIMenu(children: groups.map { UIMenu(title: "", options: .displayInline, children: $0) })
}

final class StyledMenuButton: UIButton {
    var radius: CGFloat = 0
    private var pendingClose: (() -> Void)?
    /// 메뉴가 단추로 다 돌아온 뒤에 할 일 (0.6초 안에 안 끝나면 그냥 해요)
    func afterClose(_ f: @escaping () -> Void) {
        pendingClose = f
        DispatchQueue.main.asyncAfter(deadline: .now() + 0.6) { [weak self] in self?.flushClose() }
    }
    private func flushClose() { let f = pendingClose; pendingClose = nil; f?() }
    override func contextMenuInteraction(_ interaction: UIContextMenuInteraction, willEndFor configuration: UIContextMenuConfiguration, animator: UIContextMenuInteractionAnimating?) {
        super.contextMenuInteraction(interaction, willEndFor: configuration, animator: animator)
        if let animator { animator.addCompletion { [weak self] in self?.flushClose() } } else { flushClose() }
    }
    private func whole() -> UITargetedPreview {
        let p = UIPreviewParameters()
        p.visiblePath = UIBezierPath(roundedRect: bounds, cornerRadius: radius)
        p.backgroundColor = .clear
        return UITargetedPreview(view: self, parameters: p)
    }
    override func contextMenuInteraction(_ interaction: UIContextMenuInteraction, previewForHighlightingMenuWithConfiguration configuration: UIContextMenuConfiguration) -> UITargetedPreview? { whole() }
    override func contextMenuInteraction(_ interaction: UIContextMenuInteraction, previewForDismissingMenuWithConfiguration configuration: UIContextMenuConfiguration) -> UITargetedPreview? { whole() }
}

final class ScribbleBlocker: NSObject, UIScribbleInteractionDelegate {
    func scribbleInteraction(_ interaction: UIScribbleInteraction, shouldBeginAt location: CGPoint) -> Bool { false }
}

/// 언제 뜨기 시작했는지 재는 액션시트 (시간 재기용, 12/4)
final class TimedAlert: UIAlertController {
    var t0: CFTimeInterval = 0
    var tWill: CFTimeInterval?
    override func viewWillAppear(_ animated: Bool) { tWill = CACurrentMediaTime(); super.viewWillAppear(animated) }
}


// MARK: - 노트 분류 팝오버 (12/5): '+ 추가'·'편집'을 누르면 iPad 기본 팝오버
// 헤더 = 왼쪽 닫기(×) · 가운데 제목('새 분류' / '분류 편집') · 오른쪽 확인(✓, 비어 있으면 흐림), 아래 글자 칸 하나.
// 확인(또는 키보드 return) → window.lumenibCatPop('이름'), 닫기·바깥 누름 → window.lumenibCatPop(null)
final class CatPopoverController: UIViewController, UITextFieldDelegate, UIPopoverPresentationControllerDelegate {
    let field = UITextField()
    var initial = ""
    var popover = false // 노트 쓰는 화면: 칩 아래 작은 팝오버 (102와 같이). 아니면 가운데 큰 창 (103~)
    var onDone: ((String?) -> Void)?
    private var finished = false
    private lazy var okItem = UIBarButtonItem(image: UIImage(systemName: "checkmark"), style: .prominent, target: self, action: #selector(ok))

    override func viewDidLoad() {
        super.viewDidLoad()
        if popover { loadPopover(); return }
        // 102 → 103 (민정님): 설정 앱 '이름' 고치기처럼 가운데 큰 창(formSheet). 회색 바탕 위 흰 묶음 한 줄 [이름 | 글자 칸]
        view.backgroundColor = .systemGroupedBackground
        navigationItem.leftBarButtonItem = UIBarButtonItem(image: UIImage(systemName: "xmark"), style: .plain, target: self, action: #selector(close))
        navigationItem.rightBarButtonItem = okItem
        let card = UIView()
        card.backgroundColor = .secondarySystemGroupedBackground
        card.layer.cornerRadius = 26; card.layer.cornerCurve = .continuous
        card.translatesAutoresizingMaskIntoConstraints = false
        view.addSubview(card)
        let label = UILabel()
        label.text = "이름"
        label.font = .preferredFont(forTextStyle: .body)
        label.translatesAutoresizingMaskIntoConstraints = false
        card.addSubview(label)
        field.text = initial
        field.font = .preferredFont(forTextStyle: .body)
        field.clearButtonMode = .whileEditing
        field.returnKeyType = .done
        field.autocorrectionType = .no
        field.delegate = self
        field.addTarget(self, action: #selector(changed), for: .editingChanged)
        field.translatesAutoresizingMaskIntoConstraints = false
        card.addSubview(field)
        NSLayoutConstraint.activate([
            card.leadingAnchor.constraint(equalTo: view.safeAreaLayoutGuide.leadingAnchor, constant: 16),
            card.trailingAnchor.constraint(equalTo: view.safeAreaLayoutGuide.trailingAnchor, constant: -16),
            card.topAnchor.constraint(equalTo: view.safeAreaLayoutGuide.topAnchor, constant: 24),
            card.heightAnchor.constraint(equalToConstant: 52),
            label.leadingAnchor.constraint(equalTo: card.leadingAnchor, constant: 20),
            label.centerYAnchor.constraint(equalTo: card.centerYAnchor),
            label.widthAnchor.constraint(equalToConstant: 96),
            field.leadingAnchor.constraint(equalTo: label.trailingAnchor, constant: 12),
            field.trailingAnchor.constraint(equalTo: card.trailingAnchor, constant: -16),
            field.topAnchor.constraint(equalTo: card.topAnchor),
            field.bottomAnchor.constraint(equalTo: card.bottomAnchor),
        ])
        changed()
    }
    // 팝오버 모양 (98~102): 글자 칸 하나 (위 8 · 칸 44 · 아래 20)
    private func loadPopover() {
        view.backgroundColor = .clear
        navigationItem.leftBarButtonItem = UIBarButtonItem(image: UIImage(systemName: "xmark"), style: .plain, target: self, action: #selector(close))
        navigationItem.rightBarButtonItem = okItem
        field.text = initial
        field.font = .systemFont(ofSize: 17)
        field.clearButtonMode = .whileEditing
        field.returnKeyType = .done
        field.autocorrectionType = .no
        field.delegate = self
        field.backgroundColor = .tertiarySystemFill
        field.layer.cornerRadius = 12
        field.leftView = UIView(frame: CGRect(x: 0, y: 0, width: 12, height: 1)); field.leftViewMode = .always
        field.addTarget(self, action: #selector(changed), for: .editingChanged)
        field.translatesAutoresizingMaskIntoConstraints = false
        view.addSubview(field)
        NSLayoutConstraint.activate([
            field.leadingAnchor.constraint(equalTo: view.safeAreaLayoutGuide.leadingAnchor, constant: 16),
            field.trailingAnchor.constraint(equalTo: view.safeAreaLayoutGuide.trailingAnchor, constant: -16),
            field.topAnchor.constraint(equalTo: view.safeAreaLayoutGuide.topAnchor, constant: 8),
            field.heightAnchor.constraint(equalToConstant: 44),
            field.bottomAnchor.constraint(equalTo: view.safeAreaLayoutGuide.bottomAnchor, constant: -20),
        ])
        let fit = view.systemLayoutSizeFitting(CGSize(width: 320, height: 0), withHorizontalFittingPriority: .required, verticalFittingPriority: .fittingSizeLevel)
        preferredContentSize = CGSize(width: 320, height: max(72, ceil(fit.height)))
        changed()
    }
    override func viewDidAppear(_ animated: Bool) { super.viewDidAppear(animated); field.becomeFirstResponder(); if !initial.isEmpty { field.selectAll(nil) } }
    private var value: String { (field.text ?? "").trimmingCharacters(in: .whitespacesAndNewlines) }
    @objc private func changed() {
        if let t = field.text, t.count > 20 { field.text = String(t.prefix(20)) }
        okItem.isEnabled = !value.isEmpty && value != initial
    }
    func textFieldShouldReturn(_ textField: UITextField) -> Bool { if okItem.isEnabled { ok() }; return false }
    @objc private func ok() { finish(value) }
    @objc private func close() { finish(nil) }
    private func finish(_ v: String?) {
        guard !finished else { return }
        finished = true
        dismiss(animated: true)
        onDone?(v)
    }
    // 바깥을 눌러 닫으면 취소
    func presentationControllerDidDismiss(_ presentationController: UIPresentationController) { if !finished { finished = true; onDone?(nil) } }
    func adaptivePresentationStyle(for controller: UIPresentationController, traitCollection: UITraitCollection) -> UIModalPresentationStyle { .none }
}

extension PencilBridgeViewController {
    fileprivate func presentCatPopover(_ b: [String: Any]) {
        guard let web = webView else { return }
        let vc = CatPopoverController()
        vc.title = (b["title"] as? String) ?? "새 분류"
        vc.initial = (b["value"] as? String) ?? ""
        vc.field.placeholder = (b["placeholder"] as? String) ?? ""
        vc.onDone = { [weak self] v in
            var arg = "null"
            if let v, let d = try? JSONSerialization.data(withJSONObject: [v]), let s = String(data: d, encoding: .utf8) { arg = String(s.dropFirst().dropLast()) }
            self?.js("window.lumenibCatPop && window.lumenibCatPop(\(arg))")
        }
        vc.popover = (b["style"] as? String) != "sheet" // 새 분류 · 칩 편집은 칩 아래 팝오버 (민정님 "편집만 우선", 104)
        let nav = UINavigationController(rootViewController: vc)
        if vc.popover { // 노트 쓰는 화면: 칩 아래 작은 팝오버 (민정님, 103 → 104)
            nav.modalPresentationStyle = .popover
            vc.loadViewIfNeeded()
            if let pop = nav.popoverPresentationController {
                pop.delegate = vc
                pop.sourceView = web
                if let a = b["rect"] as? [Any], a.count == 4 {
                    let v = a.map { CGFloat(($0 as? NSNumber)?.doubleValue ?? 0) }
                    pop.sourceRect = CGRect(x: v[0], y: v[1], width: v[2], height: v[3])
                }
                pop.permittedArrowDirections = [.up, .down]
            }
        } else {
            nav.modalPresentationStyle = .formSheet // 노트 쓰기 전(본문 고르기): 가운데 큰 창 (설정 앱 이름 고치기처럼, 103~). 아래로 쓸어 닫으면 취소
        }
        nav.presentationController?.delegate = vc
        present(nav, animated: true)
    }
}


// MARK: - 길게 누른 자리에서 iPad 기본 메뉴 (12/5, 분류 칩 편집 / 삭제)
// 그 자리에 안 보이는 메뉴 단추를 잠깐 얹고 performPrimaryAction으로 메뉴를 펼쳐요. 고른 항목은 메뉴가 다 닫힌 뒤에 웹에 알려요
// (메뉴가 접히는 중에 확인 창을 띄우면 안 떠서). 0.6초 안에 안 펼쳐지면 웹이 자기 메뉴로 대신 띄워요(lumenibCtxMenuDone(false))
extension PencilBridgeViewController {
    // 가운데 알림: 제목 · 설명 · [취소] [삭제(빨강)]. 삭제는 창이 닫힌 뒤 웹에 알려요
    fileprivate func presentCatAlert(_ a: [String: Any], confirm: String) {
        let ac = UIAlertController(title: a["title"] as? String, message: a["message"] as? String, preferredStyle: .alert)
        ac.addAction(UIAlertAction(title: (a["cancel"] as? String) ?? "취소", style: .cancel))
        ac.addAction(UIAlertAction(title: (a["ok"] as? String) ?? "삭제", style: .destructive) { [weak self] _ in
            self?.js("window.lumenibMenuPick && window.lumenibMenuPick('\(confirm)')")
        })
        present(ac, animated: true)
    }
    // 다음 창(액션시트 · 분류 팝오버)이 떴는지 (메뉴 자체는 세지 않아요)
    fileprivate func ctxNextShown() -> Bool {
        let p = presentedViewController
        return p is UIAlertController || ((p as? UINavigationController)?.viewControllers.first is CatPopoverController)
    }
    fileprivate func presentCtxMenu(_ b: [String: Any]) {
        guard let web = webView, let a = b["rect"] as? [Any], a.count == 4 else { return }
        let v = a.map { CGFloat(($0 as? NSNumber)?.doubleValue ?? 0) }
        let btn = MenuButton(type: .custom)
        let chipRect = CGRect(x: v[0], y: v[1], width: v[2], height: v[3])
        // 메뉴는 칩을 덮지 않고 칩 바로 아래에 떠요: 칩 아래 끝에 얇은 투명 단추를 두고 거기서 펼쳐요 (101 → 102, 민정님)
        // (칩 위에 뜨면 한 번 더 누를 때 바로 '편집'이 눌렸어요)
        btn.frame = CGRect(x: chipRect.minX, y: chipRect.maxY + 2, width: chipRect.width, height: 2)
        btn.backgroundColor = .clear
        let snapChip: () -> UIView? = { [weak web] in // 그 자리 웹 화면을 비추는 가벼운 복사 뷰 (메뉴 단추와 같은 방식)
            guard let web, let v = web.resizableSnapshotView(from: chipRect, afterScreenUpdates: false, withCapInsets: .zero) else { return nil }
            v.frame = chipRect; v.isUserInteractionEnabled = false
            return v
        }
        var picked: String?
        var shown = false
        var next: (() -> Void)? // 바로 띄운 다음 창이 메뉴가 닫히는 중이라 안 떴으면, 다 닫힌 뒤 한 번 더
        let items = (b["items"] as? [[String: Any]]) ?? []
        let rect = b["rect"] ?? []
        btn.menu = lumenibMenu(items) { [weak self] id in
            guard let self else { return }
            let it = items.first(where: { ($0["id"] as? String) == id })
            if let al = it?["alert"] as? [String: Any] { // 삭제 → 가운데 iPad 기본 알림, 고르는 즉시 (101~)
                next = { [weak self] in self?.presentCatAlert(al, confirm: id + "!") }
            } else if var sheet = it?["sheet"] as? [String: Any] { // 삭제 → iPad 기본 액션시트, 고르는 즉시 (98~100)
                sheet["rect"] = rect; sheet["confirm"] = id + "!"
                next = { [weak self, weak web] in
                    var sh = sheet
                    let v = snapChip()
                    if let web, let v { web.addSubview(v); sh["sourceView"] = v }
                    self?.presentActionSheet(sh)
                    if self?.ctxNextShown() != true { v?.removeFromSuperview() } // 안 떴으면(메뉴가 닫히는 중) 다음 번에 다시 만들어요
                }
            } else if var pop = it?["pop"] as? [String: Any] { // 편집 → iPad 기본 팝오버, 고르는 즉시 (98~)
                pop["rect"] = rect
                next = { [weak self] in self?.presentCatPopover(pop) }
            } else { picked = id; return }
            next?()
            if self.ctxNextShown() { next = nil }
        }
        btn.showsMenuAsPrimaryAction = true
        btn.onShown = { [weak self, weak btn] open in
            if open { shown = true; return }
            btn?.removeFromSuperview()
            if let n = next, self?.ctxNextShown() == false { n() }
            next = nil
            if let id = picked { self?.menuPicked(id) } // 사진 보관함 · 사진 찍기는 앱이 바로 띄우고, 나머지는 웹으로(예전과 같은 lumenibMenuPick) (설정 '사진 바꾸기', 120~)
            self?.js("window.lumenibCtxMenuDone && window.lumenibCtxMenuDone(true)")
        }
        web.addSubview(btn)
        btn.performPrimaryAction()
        DispatchQueue.main.asyncAfter(deadline: .now() + 0.6) { [weak self, weak btn] in
            guard !shown else { return }
            btn?.removeFromSuperview()
            self?.js("window.lumenibCtxMenuDone && window.lumenibCtxMenuDone(false)")
        }
    }
}


// MARK: - 분류 편집 (12/5 피그마 '분류 · 남은 화면' ④ · DS Sheet · 헤더): 가운데 폼 시트 + 화면 넘김
// 목록: × (바꾼 것 취소) · '분류 편집' · ✓ (저장). 분류마다 [이름 | 노트 N | >], 따로 [+ 새 분류], 아래 안내 글.
// 줄을 누르면 '분류 이름' 화면으로 넘어가요: [이름 | 글자 칸] + 안내 + '분류 삭제'(빨강 → 그 줄에서 확인 액션시트).
// '+ 새 분류'는 같은 화면(제목 '새 분류', 삭제 없음). 모든 바뀜은 목록의 ✓를 눌러야 저장돼요.
// 결과는 window.lumenibCatManage([{ id, name }]) (id "" = 새 분류), 취소는 lumenibCatManage(null)
final class CatManageController: UITableViewController, UIAdaptivePresentationControllerDelegate {
    final class Row { var id: String; var name: String; var count: Int; init(id: String, name: String, count: Int) { self.id = id; self.name = name; self.count = count } }
    var rows: [Row] = []
    var help = ""
    var placeholder = ""
    var onDone: (([[String: Any]]?) -> Void)?
    private var finished = false

    init() { super.init(style: .insetGrouped) }
    required init?(coder: NSCoder) { fatalError() }

    override func viewDidLoad() {
        super.viewDidLoad()
        title = "분류 편집"
        navigationItem.leftBarButtonItem = UIBarButtonItem(image: UIImage(systemName: "xmark"), style: .plain, target: self, action: #selector(close))
        navigationItem.rightBarButtonItem = UIBarButtonItem(image: UIImage(systemName: "checkmark"), style: .prominent, target: self, action: #selector(save))
        navigationItem.backButtonDisplayMode = .minimal
        tableView.rowHeight = 52
    }
    override func viewWillAppear(_ animated: Bool) { super.viewWillAppear(animated); tableView.reloadData() }

    override func numberOfSections(in tableView: UITableView) -> Int { 2 }
    override func tableView(_ tableView: UITableView, numberOfRowsInSection section: Int) -> Int { section == 0 ? rows.count : 1 }
    override func tableView(_ tableView: UITableView, titleForFooterInSection section: Int) -> String? { section == 1 ? help : nil }

    override func tableView(_ tableView: UITableView, cellForRowAt indexPath: IndexPath) -> UITableViewCell {
        if indexPath.section == 1 {
            let cell = UITableViewCell(style: .default, reuseIdentifier: nil)
            var c = cell.defaultContentConfiguration()
            c.text = "새 분류"
            c.textProperties.font = .systemFont(ofSize: 17, weight: .semibold)
            c.image = UIImage(systemName: "plus")
            c.imageProperties.tintColor = .label
            cell.contentConfiguration = c
            return cell
        }
        let r = rows[indexPath.row]
        let cell = UITableViewCell(style: .value1, reuseIdentifier: nil)
        var c = UIListContentConfiguration.valueCell()
        c.text = r.name
        c.secondaryText = "노트 \(r.count)"
        cell.contentConfiguration = c
        cell.accessoryType = .disclosureIndicator
        return cell
    }

    override func tableView(_ tableView: UITableView, didSelectRowAt indexPath: IndexPath) {
        tableView.deselectRow(at: indexPath, animated: true)
        let vc = CatNameController()
        vc.placeholder = placeholder
        if indexPath.section == 1 {
            vc.title = "새 분류"
            vc.taken = rows.map { $0.name }
            vc.onSave = { [weak self] v in self?.rows.append(Row(id: "", name: v, count: 0)) }
        } else {
            let r = rows[indexPath.row]
            vc.title = "분류 이름"
            vc.initial = r.name
            vc.count = r.count
            vc.taken = rows.filter { $0 !== r }.map { $0.name }
            vc.onSave = { v in r.name = v }
            vc.onDelete = { [weak self] in self?.rows.removeAll { $0 === r } }
        }
        navigationController?.pushViewController(vc, animated: true)
    }

    @objc private func save() { view.endEditing(true); finish(rows.map { ["id": $0.id, "name": $0.name] }) }
    @objc private func close() { finish(nil) }
    private func finish(_ v: [[String: Any]]?) {
        guard !finished else { return }
        finished = true
        dismiss(animated: true)
        onDone?(v)
    }
    // 아래로 쓸어 닫으면 취소
    func presentationControllerDidDismiss(_ presentationController: UIPresentationController) { if !finished { finished = true; onDone?(nil) } }
}

// '분류 이름' / '새 분류' 화면 (피그마 1007:43004 · 1011:43123): < 뒤로 · 제목 · ✓ (비었거나 그대로면 흐림)
final class CatNameController: UITableViewController, UITextFieldDelegate {
    var initial = ""
    var placeholder = ""
    var count: Int?           // 고칠 때만 (안내 글 · 분류 삭제)
    var taken: [String] = []  // 같은 이름 막기
    var onSave: ((String) -> Void)?
    var onDelete: (() -> Void)?
    private let field = UITextField()
    private lazy var okItem = UIBarButtonItem(image: UIImage(systemName: "checkmark"), style: .prominent, target: self, action: #selector(ok))

    init() { super.init(style: .insetGrouped) }
    required init?(coder: NSCoder) { fatalError() }

    override func viewDidLoad() {
        super.viewDidLoad()
        navigationItem.rightBarButtonItem = okItem
        tableView.rowHeight = 52
        field.text = initial
        field.placeholder = placeholder
        field.font = .systemFont(ofSize: 17)
        field.clearButtonMode = .whileEditing
        field.returnKeyType = .done
        field.autocorrectionType = .no
        field.delegate = self
        field.addTarget(self, action: #selector(changed), for: .editingChanged)
        changed()
    }
    override func viewWillAppear(_ animated: Bool) { super.viewWillAppear(animated); field.becomeFirstResponder() } // 넘어오면 바로 커서 · 키보드

    override func numberOfSections(in tableView: UITableView) -> Int { count == nil ? 1 : 2 }
    override func tableView(_ tableView: UITableView, numberOfRowsInSection section: Int) -> Int { 1 }
    override func tableView(_ tableView: UITableView, titleForFooterInSection section: Int) -> String? {
        if section == 0, let n = count { return "노트 \(n)개에 쓰인 분류예요. 이름을 바꾸면 그 노트에도 바로 반영돼요." }
        return nil
    }
    override func tableView(_ tableView: UITableView, cellForRowAt indexPath: IndexPath) -> UITableViewCell {
        let cell = UITableViewCell(style: .default, reuseIdentifier: nil)
        if indexPath.section == 1 {
            var c = cell.defaultContentConfiguration()
            c.text = "분류 삭제"
            c.textProperties.color = .systemRed
            cell.contentConfiguration = c
            return cell
        }
        cell.selectionStyle = .none
        let label = UILabel()
        label.text = "이름"
        label.font = .systemFont(ofSize: 17)
        label.translatesAutoresizingMaskIntoConstraints = false
        field.translatesAutoresizingMaskIntoConstraints = false
        cell.contentView.addSubview(label)
        cell.contentView.addSubview(field)
        NSLayoutConstraint.activate([
            label.leadingAnchor.constraint(equalTo: cell.contentView.layoutMarginsGuide.leadingAnchor),
            label.centerYAnchor.constraint(equalTo: cell.contentView.centerYAnchor),
            label.widthAnchor.constraint(equalToConstant: 116),
            field.leadingAnchor.constraint(equalTo: label.trailingAnchor, constant: 12),
            field.trailingAnchor.constraint(equalTo: cell.contentView.layoutMarginsGuide.trailingAnchor),
            field.topAnchor.constraint(equalTo: cell.contentView.topAnchor),
            field.bottomAnchor.constraint(equalTo: cell.contentView.bottomAnchor),
        ])
        return cell
    }
    override func tableView(_ tableView: UITableView, didSelectRowAt indexPath: IndexPath) {
        tableView.deselectRow(at: indexPath, animated: true)
        if indexPath.section == 0 { field.becomeFirstResponder(); return }
        // 분류 삭제 → 그 줄에서 확인 액션시트 (진짜 표 줄이라 iPad가 그 자리에서 펼쳐요)
        view.endEditing(true)
        let name = initial
        let ac = UIAlertController(title: nil, message: "'\(name)' 분류를 지울까요? 이 분류로 묶인 노트 \(count ?? 0)개는 '분류 없음'이 돼요.", preferredStyle: .actionSheet)
        ac.addAction(UIAlertAction(title: "삭제", style: .destructive) { [weak self] _ in
            self?.onDelete?()
            self?.navigationController?.popViewController(animated: true)
        })
        ac.addAction(UIAlertAction(title: "취소", style: .cancel))
        if let pop = ac.popoverPresentationController, let cell = tableView.cellForRow(at: indexPath) { pop.sourceItem = cell }
        present(ac, animated: true)
    }

    private var value: String { (field.text ?? "").trimmingCharacters(in: .whitespacesAndNewlines) }
    @objc private func changed() {
        if let t = field.text, t.count > 20 { field.text = String(t.prefix(20)) }
        okItem.isEnabled = !value.isEmpty && value != initial
    }
    func textFieldShouldReturn(_ textField: UITextField) -> Bool { if okItem.isEnabled { ok() }; return false }
    @objc private func ok() {
        let v = value
        guard !v.isEmpty else { return }
        if taken.contains(where: { $0.trimmingCharacters(in: .whitespaces).lowercased() == v.lowercased() }) {
            let ac = UIAlertController(title: "같은 이름의 분류가 있어요", message: nil, preferredStyle: .alert)
            ac.addAction(UIAlertAction(title: "확인", style: .default))
            present(ac, animated: true)
            return
        }
        onSave?(v)
        navigationController?.popViewController(animated: true)
    }
}

extension PencilBridgeViewController {
    fileprivate func presentCatManage(_ b: [String: Any]) {
        let vc = CatManageController()
        vc.rows = ((b["items"] as? [[String: Any]]) ?? []).map {
            .init(id: $0["id"] as? String ?? "", name: $0["name"] as? String ?? "", count: ($0["count"] as? NSNumber)?.intValue ?? 0)
        }
        vc.help = (b["help"] as? String) ?? ""
        vc.placeholder = (b["placeholder"] as? String) ?? ""
        vc.onDone = { [weak self] v in
            var arg = "null"
            if let v, let d = try? JSONSerialization.data(withJSONObject: v), let s = String(data: d, encoding: .utf8) { arg = s }
            self?.js("window.lumenibCatManage && window.lumenibCatManage(\(arg))")
        }
        let nav = UINavigationController(rootViewController: vc)
        nav.modalPresentationStyle = .formSheet
        nav.preferredContentSize = CGSize(width: 580, height: 620) // 피그마 Sheet 580 × 620
        nav.presentationController?.delegate = vc
        present(nav, animated: true)
    }
}

// 올가미 메뉴 · 색 고르는 창 (12/7): 웹 메뉴는 앱 글씨 판 아래로 깔려서, 웹이 잡은 자리 그대로 앱이 글씨 위에 그려요.
// 웹이 보낸 것: bar {rect, items[{a, rect, label, icon, text, dots[{c, hl, rect}]}]}, pal {rect, heads[{t, rect}], sw[{c, hl, on, rect}]} (웹뷰 좌표)
final class LassoMenuView: UIView {
    var onTap: ((String, String?, Int) -> Void)?
    private let bar = UIView(), pal = UIView()
    override init(frame: CGRect) {
        super.init(frame: frame)
        backgroundColor = .clear
        // 피그마 Selection Bar (12/7): 둥근 알약, bg/card · border/card · 그림자 y8 blur32 12%
        bar.layer.shadowColor = UIColor.black.cgColor; bar.layer.shadowOpacity = 0.12; bar.layer.shadowRadius = 16; bar.layer.shadowOffset = CGSize(width: 0, height: 8)
        pal.backgroundColor = .white
        pal.layer.cornerRadius = 14; pal.layer.cornerCurve = .continuous
        pal.layer.shadowColor = UIColor.black.cgColor; pal.layer.shadowOpacity = 0.18; pal.layer.shadowRadius = 14; pal.layer.shadowOffset = CGSize(width: 0, height: 8)
        pal.layer.borderWidth = 0.5; pal.layer.borderColor = UIColor(white: 0, alpha: 0.06).cgColor
        addSubview(bar); addSubview(pal)
        isHidden = true
    }
    required init?(coder: NSCoder) { fatalError() }
    // 메뉴·색 창이 없는 곳은 아래(글씨 판·웹)가 그대로 받아요
    override func hitTest(_ point: CGPoint, with event: UIEvent?) -> UIView? {
        let v = super.hitTest(point, with: event)
        return v === self ? nil : v
    }
    private static func rect(_ a: Any?) -> CGRect? {
        guard let a = a as? [Any], a.count >= 4 else { return nil }
        let v = a.map { CGFloat(($0 as? NSNumber)?.doubleValue ?? 0) }
        return CGRect(x: v[0], y: v[1], width: v[2], height: v[3])
    }
    func update(_ b: [String: Any]) {
        guard let bd = b["bar"] as? [String: Any], let br = Self.rect(bd["rect"]) else { isHidden = true; bar.subviews.forEach { $0.removeFromSuperview() }; pal.subviews.forEach { $0.removeFromSuperview() }; return }
        isHidden = false
        CATransaction.begin(); CATransaction.setDisableActions(true)
        bar.frame = br
        bar.subviews.forEach { $0.removeFromSuperview() }
        bar.backgroundColor = UIColor(hexString: bd["bg"] as? String ?? "#ffffff")
        bar.layer.cornerRadius = br.height / 2
        let bc = bd["border"] as? String ?? ""
        bar.layer.borderWidth = bc.isEmpty ? 0 : 1; bar.layer.borderColor = bc.isEmpty ? nil : UIColor(hexString: bc).cgColor
        bar.layer.shadowPath = UIBezierPath(roundedRect: bar.bounds, cornerRadius: br.height / 2).cgPath
        let iconC = UIColor(hexString: bd["icon"] as? String ?? "#111111")
        let ringC = UIColor(hexString: bd["ring"] as? String ?? "#d4d4d4")
        for dv in bd["divs"] as? [Any] ?? [] {
            guard let r = Self.rect(dv) else { continue }
            let v = UIView(frame: r.offsetBy(dx: -br.minX, dy: -br.minY)); v.isUserInteractionEnabled = false
            v.backgroundColor = UIColor(hexString: bd["div"] as? String ?? "#e8e8e8")
            bar.addSubview(v)
        }
        let items = bd["items"] as? [[String: Any]] ?? []
        for it in items {
            guard let r0 = Self.rect(it["rect"]) else { continue }
            let r = r0.offsetBy(dx: -br.minX, dy: -br.minY)
            let a = it["a"] as? String ?? ""
            let hl = (it["hl"] as? NSNumber)?.intValue ?? 0
            let btn = UIButton(type: .custom)
            btn.frame = r
            btn.accessibilityLabel = it["label"] as? String
            if let d = it["path"] as? String, !d.isEmpty {
                // 웹과 같은 피그마 아이콘 패스 (24×24)를 그대로
                let sh = CAShapeLayer()
                sh.path = SVGPath.cgPath(d)
                sh.fillColor = iconC.cgColor
                sh.fillRule = ((it["eo"] as? NSNumber)?.intValue ?? 0) == 1 ? .evenOdd : .nonZero
                sh.frame = CGRect(x: (r.width - 24) / 2, y: (r.height - 24) / 2, width: 24, height: 24)
                btn.layer.addSublayer(sh)
            } else if let t = it["text"] as? String, !t.isEmpty {
                btn.setTitle(t, for: .normal); btn.setTitleColor(UIColor(hexString: bd["text"] as? String ?? "#111111"), for: .normal)
                btn.titleLabel?.font = .systemFont(ofSize: CGFloat((it["fs"] as? NSNumber)?.doubleValue ?? 13), weight: .semibold)
                btn.titleLabel?.lineBreakMode = .byClipping; btn.titleLabel?.adjustsFontSizeToFitWidth = true; btn.titleLabel?.minimumScaleFactor = 0.8 // 글자가 '붙…기'처럼 잘리지 않게
            }
            for d in it["dots"] as? [[String: Any]] ?? [] {
                guard let dr = Self.rect(d["rect"]) else { continue }
                let f = dr.offsetBy(dx: -r0.minX, dy: -r0.minY)
                let dot = UIView(frame: f)
                dot.isUserInteractionEnabled = false
                dot.layer.cornerRadius = min(f.width, f.height) / 2
                dot.clipsToBounds = true
                if ((d["mix"] as? NSNumber)?.intValue ?? 0) == 1 {
                    // 같은 종류에 색이 섞이면 색상휠 (굿노트처럼)
                    let g = CAGradientLayer()
                    g.type = .conic; g.frame = dot.bounds
                    g.startPoint = CGPoint(x: 0.5, y: 0.5); g.endPoint = CGPoint(x: 0.5, y: 0)
                    g.colors = ["#ff3b30", "#ff9500", "#ffcc00", "#34c759", "#00c7be", "#007aff", "#5856d6", "#af52de", "#ff2d55", "#ff3b30"].map { UIColor(hexString: $0).cgColor }
                    dot.layer.addSublayer(g)
                } else {
                    dot.backgroundColor = UIColor(hexString: d["c"] as? String ?? "#ffffff")
                }
                let ring = CAShapeLayer()
                ring.path = UIBezierPath(roundedRect: dot.bounds.insetBy(dx: 0.5, dy: 0.5), cornerRadius: min(f.width, f.height) / 2 - 0.5).cgPath
                ring.fillColor = nil; ring.strokeColor = ringC.cgColor; ring.lineWidth = 1
                dot.layer.addSublayer(ring)
                btn.addSubview(dot)
            }
            btn.addAction(UIAction { [weak self] _ in self?.onTap?(a, a == "color" ? "" : nil, hl) }, for: .touchDown)
            bar.addSubview(btn)
        }
        pal.subviews.forEach { $0.removeFromSuperview() }
        if let pd = b["pal"] as? [String: Any], let pr = Self.rect(pd["rect"]) {
            pal.isHidden = false
            pal.frame = pr
            pal.layer.shadowPath = UIBezierPath(roundedRect: pal.bounds, cornerRadius: 14).cgPath
            for h in pd["heads"] as? [[String: Any]] ?? [] {
                guard let r = Self.rect(h["rect"]) else { continue }
                let l = UILabel(frame: r.offsetBy(dx: -pr.minX, dy: -pr.minY))
                l.text = h["t"] as? String; l.font = .systemFont(ofSize: 12, weight: .semibold); l.textColor = UIColor(white: 0.42, alpha: 1)
                pal.addSubview(l)
            }
            for s in pd["sw"] as? [[String: Any]] ?? [] {
                guard let r = Self.rect(s["rect"]) else { continue }
                let c = s["c"] as? String ?? "#000000", hl = (s["hl"] as? NSNumber)?.intValue ?? 0
                let on = ((s["on"] as? NSNumber)?.intValue ?? 0) == 1
                let f = r.offsetBy(dx: -pr.minX, dy: -pr.minY)
                let btn = UIButton(type: .custom)
                btn.frame = f.insetBy(dx: -6, dy: -6) // 누르는 자리는 조금 넓게
                btn.accessibilityLabel = c
                let dot = UIView(frame: CGRect(x: 6, y: 6, width: f.width, height: f.height))
                dot.isUserInteractionEnabled = false
                dot.backgroundColor = UIColor(hexString: c); dot.layer.cornerRadius = f.width / 2
                btn.addSubview(dot)
                if on {
                    let ring = UIView(frame: dot.frame.insetBy(dx: -4, dy: -4))
                    ring.isUserInteractionEnabled = false
                    ring.layer.cornerRadius = ring.bounds.width / 2; ring.layer.borderWidth = 2; ring.layer.borderColor = UIColor(white: 0.07, alpha: 1).cgColor
                    btn.addSubview(ring)
                }
                btn.addAction(UIAction { [weak self] _ in self?.onTap?("pal", c, hl) }, for: .touchDown)
                pal.addSubview(btn)
            }
        } else { pal.isHidden = true }
        CATransaction.commit()
    }
}

/// 피그마에서 내보낸 SVG 패스(절대 좌표 M L H V C Z)를 CGPath로 (올가미 메뉴 아이콘, 12/7)
enum SVGPath {
    static func cgPath(_ d: String) -> CGPath {
        let p = CGMutablePath()
        var toks: [String] = [], cur = ""
        func flush() { if !cur.isEmpty { toks.append(cur); cur = "" } }
        for ch in d {
            if ch.isLetter && ch != "e" && ch != "E" { flush(); toks.append(String(ch)) }
            else if ch == "," || ch == " " { flush() }
            else if ch == "-" && !cur.isEmpty && !(cur.last == "e" || cur.last == "E") { flush(); cur.append(ch) }
            else if ch == "." && cur.contains(".") { flush(); cur = "0." } // ".5.5" 같은 줄임
            else { cur.append(ch) }
        }
        flush()
        var i = 0, cmd = "M", pt = CGPoint.zero, start = CGPoint.zero
        func num() -> CGFloat { defer { i += 1 }; return CGFloat(Double(toks[i]) ?? 0) }
        while i < toks.count {
            if let c = toks[i].first, c.isLetter { cmd = toks[i]; i += 1; if cmd == "Z" || cmd == "z" { p.closeSubpath(); pt = start; continue } }
            guard i < toks.count else { break }
            switch cmd {
            case "M": pt = CGPoint(x: num(), y: num()); p.move(to: pt); start = pt; cmd = "L"
            case "L": pt = CGPoint(x: num(), y: num()); p.addLine(to: pt)
            case "H": pt.x = num(); p.addLine(to: pt)
            case "V": pt.y = num(); p.addLine(to: pt)
            case "C":
                let c1 = CGPoint(x: num(), y: num()), c2 = CGPoint(x: num(), y: num()); pt = CGPoint(x: num(), y: num())
                p.addCurve(to: pt, control1: c1, control2: c2)
            default: i += 1
            }
        }
        return p
    }
}
