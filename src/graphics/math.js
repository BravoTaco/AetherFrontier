// Canvas coordinates, interpolation and deterministic random numbers.
export const W = 480;
// Canvas coordinates, interpolation and deterministic random numbers.
export const H = 320;
// Canvas coordinates, interpolation and deterministic random numbers.
export const T = Math.PI * 2;
// Canvas coordinates, interpolation and deterministic random numbers.
export const clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v));
// Canvas coordinates, interpolation and deterministic random numbers.
export const mix = (a, b, p) => a + (b - a) * p;
// Canvas coordinates, interpolation and deterministic random numbers.
export const rnd = n => {
    let x = Math.sin(n * 127.1 + 19.5) * 43758.5453;
    return x - Math.floor(x);
};
