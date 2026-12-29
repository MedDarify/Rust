"""The Rust game engine for Python: many games at once."""
import ctypes, os
import numpy as np
HERE = os.path.dirname(os.path.abspath(__file__))
PLANES, SCALARS = 38, 8
P = ctypes.c_void_p
def _lib():
    l = ctypes.CDLL(os.path.join(HERE, '../target/release/libbtk.dylib'))
    l.env_new.restype = P; l.env_new.argtypes = [ctypes.c_size_t, ctypes.c_uint64, ctypes.c_size_t, ctypes.c_char_p]
    l.env_free.argtypes = [P]; l.env_records.argtypes = [P]; l.env_records.restype = ctypes.c_size_t
    l.env_look.argtypes = [P] * 7; l.env_step.argtypes = [P] * 6
    return l
LIB = _lib()
class Env:
    def __init__(s, n, seed=1, threads=8, file=''):
        s.n, s.e = n, LIB.env_new(n, seed, threads, file.encode())
        s.planes = np.zeros((n, 2, PLANES, 600), np.uint8); s.scalars = np.zeros((n, 2, SCALARS), np.float32)
        s.paint = np.zeros((n, 600), np.uint8); s.region = np.zeros((n, 600), np.uint8); s.hits = np.zeros((n, 64), np.uint8)
        s.teacher = np.full((n, 2, 4), -1, np.int16)
        s.gap = np.zeros(n, np.float32); s.done = np.zeros(n, np.float32); s.result = np.zeros(n, np.float32); s.turns = np.zeros(n, np.int32)
    def look(s): LIB.env_look(s.e, *(a.ctypes.data for a in (s.planes, s.scalars, s.paint, s.region, s.hits, s.teacher)))
    def step(s, actions=None):
        a = np.full((s.n, 2, 4), -1, np.int16) if actions is None else np.ascontiguousarray(actions, np.int16)
        LIB.env_step(s.e, *(x.ctypes.data for x in (a, s.gap, s.done, s.result, s.turns)))
    def records(s): return LIB.env_records(s.e)
    def __del__(s): LIB.env_free(s.e)
