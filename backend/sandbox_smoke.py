"""Local smoke test; only trusted examples, not a production sandbox."""
import subprocess
import uuid
from concurrent.futures import ThreadPoolExecutor

IMAGE = 'bakalarka-python:local'

def run(code, stdin='', timeout=2):
    name = 'bakalarka-test-' + uuid.uuid4().hex
    cmd = ['docker', 'run', '--rm', '--name', name, '-i', '--network=none',
           '--read-only', '--cap-drop=ALL', '--security-opt=no-new-privileges',
           '--memory=128m', '--memory-swap=128m', '--cpus=1', '--pids-limit=32',
           '--user=65534:65534', '--log-driver=none', IMAGE, code]
    p = subprocess.Popen(cmd, stdin=subprocess.PIPE, stdout=subprocess.PIPE, stderr=subprocess.PIPE)
    def drain(stream):
        data = bytearray()
        while True:
            chunk = stream.read(4096)
            if not chunk: break
            data.extend(chunk[:max(0, 65536-len(data))])
        return data.decode('utf-8', errors='replace')
    def feed():
        try:
            p.stdin.write(stdin.encode()); p.stdin.close()
        except BrokenPipeError: pass
    with ThreadPoolExecutor(max_workers=3) as pool:
        out = pool.submit(drain,p.stdout); err = pool.submit(drain,p.stderr); pool.submit(feed)
        try:
            p.wait(timeout=timeout+3) # includes Docker startup allowance
            status = 'OK' if p.returncode == 0 else ('INTERNAL_ERROR' if p.returncode in (125,126,127) else 'RUNTIME_ERROR')
        except subprocess.TimeoutExpired:
            status = 'TIME_LIMIT_EXCEEDED'
        finally:
            subprocess.run(['docker','rm','-f',name],capture_output=True,timeout=15)
            if p.poll() is None: p.kill()
            p.wait()
        return status, out.result(), err.result()

if __name__ == '__main__':
    for label, code, stdin, expected in [
        ('correct','print(sum(map(int,input().split())))','2 3\n','5'),
        ('wrong','print(0)','','5'),
        ('loop','while True: pass','',''),
        ('error','raise ValueError("demo")','','')]:
        status, out, err = run(code, stdin)
        if status == 'OK': status = 'ACCEPTED' if out.rstrip('\n') == expected else 'WRONG_ANSWER'
        print(label, status, repr(out), repr(err[:200]))
