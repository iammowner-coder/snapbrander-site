"""로컬 확인용 모의 서버: 접수 서버 코드(apps-script/Code.gs)를 내 컴퓨터에서 그대로 실행한다

사용: python3 backend/mock_server.py [포트=8766] [저장 폴더=backend/.mock_data]   (node 필요)
 - 저장소 루트의 정적 파일을 그대로 보여 주고
 - POST /mock-api 는 gas_emulator.js 가 Code.gs 로 처리한다. 시트·드라이브 대신 저장 폴더의 state.json, files/ 를 쓴다.
 - 신청·대시보드 페이지는 localhost 에서 ?api=/mock-api 로 열면 이 서버로 보낸다.
 - 로그인 인증번호는 메일 대신 이 창에 출력된다 ("mail 주소 [snapbrander] 인증번호 1234").
 - 대표가 할 일(상태 바꾸기, 결과물 넣기)은 POST /mock-owner 로 흉내 낸다:
     {"set":["TB-…","상태","전달 완료"]}  {"put":["TB-…","결과물","a.jpg","image/jpeg","<base64>"]}  {"table":"주문"}
 - 실패 시험: ?api=/mock-api%3Ffail%3D3 처럼 열면 3번째 사진을 3번 실패시킨다 (환경변수 FAIL_ONCE=3 도 가능).
"""
from urllib.parse import parse_qs, urlparse
import json, os, re, subprocess, sys, threading, time
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
PORT = int(sys.argv[1]) if len(sys.argv) > 1 else 8766
DATA = os.path.abspath(sys.argv[2]) if len(sys.argv) > 2 else os.path.join(ROOT, "backend", ".mock_data")
DELAY = float(os.environ.get("MOCK_DELAY", "0.15"))  # 구글 서버의 느린 응답 흉내(초)
BPS = float(os.environ.get("MOCK_BPS") or (sys.argv[3] if len(sys.argv) > 3 else 0))  # 올리는 속도 흉내(바이트/초)
FAILED = {}
LOCK = threading.Lock()
GAS = None


def gas(kind, body=None):
    with LOCK:
        GAS.stdin.write(json.dumps({"kind": kind, "body": body}) + "\n")
        GAS.stdin.flush()
        return json.loads(GAS.stdout.readline())


ThreadingHTTPServer.request_queue_size = 64  # 여러 파일을 한꺼번에 불러도 연결이 끊기지 않게


class H(SimpleHTTPRequestHandler):
    def do_GET(self):
        if urlparse(self.path).path == "/mock-api":
            return self.reply(gas("get"))
        if urlparse(self.path).path == "/upload/api.js":  # 모의 서버에서는 접수 주소를 항상 내 컴퓨터로
            src = open(os.path.join(ROOT, "upload", "api.js"), encoding="utf-8").read()
            b = re.sub(r'url: "https://script\.google\.com[^"]*"', 'url: "/mock-api"', src).encode()
            self.send_response(200)
            self.send_header("Content-Type", "application/javascript; charset=utf-8")
            self.send_header("Content-Length", str(len(b)))
            self.end_headers()
            return self.wfile.write(b)
        return super().do_GET()

    def do_POST(self):
        url = urlparse(self.path)
        body = self.rfile.read(int(self.headers.get("Content-Length") or 0))
        if url.path == "/mock-owner":
            return self.reply(gas("owner", json.loads(body)))
        if url.path != "/mock-api":
            return self.send_error(404)
        q = parse_qs(url.query)
        fail = (q.get("fail") or [os.environ.get("FAIL_ONCE")])[0]
        req = json.loads(body or b"{}")
        time.sleep(DELAY + (len(body) / BPS if BPS else 0))
        if req.get("action") == "photo" and fail and str((req.get("photo") or {}).get("seq")) == fail and FAILED.get(fail, 0) < 3:
            FAILED[fail] = FAILED.get(fail, 0) + 1  # 브라우저가 3번 자동 재시도하므로 3번 실패시킴
            return self.reply({"ok": False, "error": "모의 실패 (다시 보내기 시험)"})
        self.reply(gas("post", req))

    def reply(self, out):
        b = json.dumps(out, ensure_ascii=False).encode()
        self.send_response(200)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Content-Length", str(len(b)))
        self.end_headers()
        self.wfile.write(b)

    def end_headers(self):
        self.send_header("Cache-Control", "no-store")
        super().end_headers()

    def log_message(self, fmt, *a):
        pass


if __name__ == "__main__":
    os.makedirs(DATA, exist_ok=True)
    GAS = subprocess.Popen(["node", os.path.join(ROOT, "backend", "gas_emulator.js"), DATA], stdin=subprocess.PIPE, stdout=subprocess.PIPE, text=True, encoding="utf-8")
    print(f"모의 서버: http://localhost:{PORT}  저장: {DATA}", flush=True)
    try:
        ThreadingHTTPServer(("127.0.0.1", PORT), partial(H, directory=ROOT)).serve_forever()
    finally:
        GAS.terminate()
