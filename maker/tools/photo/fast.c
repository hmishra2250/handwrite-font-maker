// Runs the small networks of lib/photo (the letter reader, and the one that cuts letters out) in browsers that can add and
// multiply four numbers at once. Built with tools/photo/fast.sh into lib/photo/fast.ts, called by lib/photo/net.ts.
// All tables have their columns rounded up to a multiple of 4.
#include <wasm_simd128.h>
#define V v128_t
#define load wasm_v128_load
#define store wasm_v128_store
#define plus(s, v, p) wasm_f32x4_add(s, wasm_f32x4_mul(v, load(p)))
#define cut(s) (zero ? wasm_f32x4_max(s, none) : (s))

enum { CONV, DEEP, WIDE, SUM, SIZE, MIX, LAST, KNOWN, TELL };
// keep: put this layer's answer aside under that number. grow: make it twice as large and add what was put aside there.
typedef struct { int kind, out, each, step, add, keep, grow; const float *w, *bias; } Layer;

// rows x a times a x b, plus bias; below zero becomes zero when asked. Zeros in x are skipped. at and val are room for a numbers each.
static void matrix(const float *x, int rows, int a, int b, const float *w, const float *bias, float *y, int zero, int *at, float *val) {
  const V none = wasm_f32x4_splat(0);
  for (int r = 0; r < rows; r++, x += a, y += b) {
    int n = 0, o = 0;
    for (int i = 0; i < a; i++) {
      at[n] = i * b;
      val[n] = x[i];
      n += x[i] != 0;
    }
    for (; o + 16 <= b; o += 16) {
      V s = load(bias + o), t = load(bias + o + 4), u = load(bias + o + 8), z = load(bias + o + 12);
      for (int i = 0; i < n; i++) {
        const V v = wasm_f32x4_splat(val[i]);
        const float *p = w + at[i] + o;
        s = plus(s, v, p), t = plus(t, v, p + 4), u = plus(u, v, p + 8), z = plus(z, v, p + 12);
      }
      store(y + o, cut(s)), store(y + o + 4, cut(t)), store(y + o + 8, cut(u)), store(y + o + 12, cut(z));
    }
    for (; o < b; o += 4) {
      V s = load(bias + o);
      for (int i = 0; i < n; i++) s = plus(s, wasm_f32x4_splat(val[i]), w + at[i] + o);
      store(y + o, cut(s));
    }
  }
}

// One 3 x 3 filter for each of c channels, with a border of zeros. room holds one picture with its border.
static void filter(const float *x, int n, int side, int c, int step, const float *w, const float *bias, float *y, float *room) {
  const V none = wasm_f32x4_splat(0);
  const int wide = (side + 2) * c, next = (side - 1) / step + 1;
  for (int i = 0; i < wide * (side + 2); i += 4) store(room + i, none);
  for (int m = 0; m < n; m++, x += side * side * c) {
    for (int r = 0; r < side; r++) for (int i = 0; i < side * c; i += 4) store(room + (r + 1) * wide + c + i, load(x + r * side * c + i));
    for (int r = 0; r < next; r++) for (int s = 0; s < next; s++, y += c) {
      const float *p = room + r * step * wide + s * step * c, *q = p + wide, *t = q + wide;
      for (int o = 0; o < c; o += 4) {
        V v = load(bias + o);
        v = plus(v, load(p + o), w + o), v = plus(v, load(p + c + o), w + c + o), v = plus(v, load(p + 2 * c + o), w + 2 * c + o);
        v = plus(v, load(q + o), w + 3 * c + o), v = plus(v, load(q + c + o), w + 4 * c + o), v = plus(v, load(q + 2 * c + o), w + 5 * c + o);
        v = plus(v, load(t + o), w + 6 * c + o), v = plus(v, load(t + c + o), w + 7 * c + o), v = plus(v, load(t + 2 * c + o), w + 8 * c + o);
        store(y + o, wasm_f32x4_max(v, none));
      }
    }
  }
}

// n pictures of side x side x 2 numbers, and what else is known about each in measures. Gives the place of n rows of answers, not yet turned into chances. room is as large as needed.
__attribute__((export_name("read"))) const float *read(const Layer *l, int layers, const float *x, int side, const float *measures, int n, float *room) {
  const float *before = 0, *known = 0;
  int c = 2;
#define take(size) (room += ((size) + 3) & ~3, room - (((size) + 3) & ~3))
  const float **kept = (const float **)take(8);
  for (; layers--; l++) {
    if (l->kind == CONV) {
      const int next = (side - 1) / l->step + 1, wide = 9 * c;
      float *flat = take(n * next * next * wide), *f = flat;
      for (int m = 0; m < n; m++, x += side * side * c) for (int r = 0; r < next; r++) for (int s = 0; s < next; s++) for (int u = 0; u < 3; u++) for (int v = 0; v < 3; v++) {
        const int R = r * l->step + u - 1, S = s * l->step + v - 1, in = R >= 0 && S >= 0 && R < side && S < side;
        for (int i = 0; i < c; i++) *f++ = in ? x[(R * side + S) * c + i] : 0;
      }
      float *y = take(n * next * next * l->out), *list = take(2 * wide);
      matrix(flat, n * next * next, wide, l->out, l->w, l->bias, y, 1, (int *)list, list + wide);
      x = before = y, side = next, c = l->out;
    } else if (l->kind == DEEP) {
      const int next = (side - 1) / l->step + 1;
      float *y = take(n * next * next * c);
      filter(x, n, side, c, l->step, l->w, l->bias, y, take((side + 2) * (side + 2) * c));
      x = y, side = next;
    } else if (l->kind == SUM) {
      float *y = take(n * c);
      for (int m = 0; m < n; m++, x += side * side * c) for (int o = 0; o < c; o += 4) {
        V v = load(l->bias + o);
        for (int k = 0; k < side * side; k++) v = plus(v, load(x + k * c + o), l->w + k * c + o);
        store(y + m * c + o, v);
      }
      x = y, side = 1;
    } else if (l->kind == SIZE) {
      float *y = take(n * l->out), *list = take(2 * l->each), *both = take(n * (c + l->out));
      matrix(measures, n, l->each, l->out, l->w, l->bias, y, 1, (int *)list, list + l->each);
      for (int m = 0; m < n; m++) {
        for (int o = 0; o < c; o += 4) store(both + m * (c + l->out) + o, load(x + m * c + o));
        for (int o = 0; o < l->out; o += 4) store(both + m * (c + l->out) + c + o, load(y + m * l->out + o));
      }
      x = both, c += l->out;
    } else if (l->kind == KNOWN) {
      float *y = take(n * l->out), *list = take(2 * l->each);
      matrix(measures, n, l->each, l->out, l->w, l->bias, y, 1, (int *)list, list + l->each);
      known = y;
    } else if (l->kind == TELL) {
      // What is known says how much to scale and shift each channel.
      float *t = take(n * l->out), *list = take(2 * l->each), *y = take(n * side * side * c), *to = y;
      matrix(known, n, l->each, l->out, l->w, l->bias, t, 0, (int *)list, list + l->each);
      for (int m = 0; m < n; m++, t += 2 * c) for (int k = 0; k < side * side; k++, x += c, to += c) for (int o = 0; o < c; o += 4) {
        const V v = load(x + o);
        store(to + o, wasm_f32x4_add(plus(v, v, t + o), load(t + c + o)));
      }
      x = before = y;
    } else {
      const int rows = n * side * side;
      float *y = take(rows * l->out), *list = take(2 * c);
      matrix(x, rows, c, l->out, l->w, l->bias, y, l->kind != LAST, (int *)list, list + c);
      // A step with `add` adds what went into the step before it.
      if (l->add) for (int i = 0; i < rows * l->out; i += 4) store(y + i, wasm_f32x4_add(load(y + i), load(before + i)));
      x = before = y, c = l->out;
    }
    if (l->keep) kept[l->keep] = x;
    if (l->grow) {
      float *y = take(n * side * side * 4 * c), *to = y;
      const float *with = kept[l->grow];
      for (int m = 0; m < n; m++, x += side * side * c) for (int r = 0; r < 2 * side; r++) for (int s = 0; s < 2 * side; s++, to += c, with += c) for (int o = 0; o < c; o += 4)
        store(to + o, wasm_f32x4_add(load(x + ((r >> 1) * side + (s >> 1)) * c + o), load(with + o)));
      x = before = y, side *= 2;
    }
  }
  return x;
}
