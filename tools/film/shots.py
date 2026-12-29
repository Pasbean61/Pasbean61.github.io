# k, name, seconds, where the car starts (metres along the lane), speed, camera place, camera aim, lens
V = 15.5; T_ = TALL
# down out of the air over the old town, along the street, to just behind the car
s0 = SofY(-46); q0 = lambda t: s0 + V * t; fall = lambda u: 1 - (1 - min(1, u)) ** 2.6 if u > 0 else 0
def dive_eye(t, u, M):
    k = fall(max(0, u)); return pos_(q0(t) - mix(150, 9.5, k), mix(26, .2, k), mix(205, 2.6, k ** .92))
shot(1, 'dive', 5.0, s0, V, dive_eye, lambda t, u, M: pos_(q0(t) + mix(150, 8, ez(min(1, max(0, u * 1.35)))), mix(-10, .0, max(0, u)), mix(0, 1.5, max(0, u))), (lambda u: mix(24, 27, u)) if not T_ else 22, lambda t, u, M: R(M, -1, 0, .7), 5.6, shake=.02)
# ahead of it, low
s1 = SofY(66); shot(2, 'front', 2.4, s1, V, lambda t, u, M: R(M, mix(10.4, 7.8, ez(u)), mix(-2.4, -3.2, u), mix(.64, .52, u)), lambda t, u, M: R(M, mix(1.2, .7, u), mix(.35, .1, u) - (0 if T_ else 1.05), .66), 50 if not T_ else 34, lambda t, u, M: R(M, 2.2, -.4, .6), 2.8, shake=.012)
# from the pavement, turning with it as it passes
s2 = SofY(128); m2 = carM(s2 + 19)
shot(4, 'pan', 2.0, s2, 17.5, lambda t, u, M: R(m2, 0, -8.8, .92), lambda t, u, M: R(M, .1 if T_ else -.62, 0, .60), 48 if not T_ else 32, lambda t, u, M: R(M, 0, -.95, .6), 2.8, shake=.004)
# behind it, towards the dome of Old College
s4 = SofY(172)
if not T_: shot(5, 'chase', 4.6, s4, V, lambda t, u, M: R(M, mix(-5.6, -8.6, ez(u)), mix(1.3, .2, ez(u)), mix(.62, 1.75, ez(u))), lambda t, u, M: R(M, 6, mix(.3, 1.45, ez(u)), mix(.85, 2.1, ez(u))), lambda u: mix(32, 29, u), lambda t, u, M: R(M, -1.9, 0, .7), 2.8, shake=.012)
else: shot(5, 'chase', 4.6, s4, V, lambda t, u, M: R(M, mix(-6.3, -8.6, ez(u)), mix(.75, .15, ez(u)), mix(.62, 1.75, ez(u))), lambda t, u, M: R(M, 6, mix(-.35, 0, u), mix(-1.1, -1.35, ez(u))), 25, lambda t, u, M: R(M, -1.9, 0, .7), 2.8, shake=.012)
# from the driver's seat, which is in the middle of this car
s6 = SofY(140)
shot(6, 'cabin', 2.4, s6, V, lambda t, u, M: R(M, .13, .0, .975), lambda t, u, M: R(M, 5, mix(.12, -.06, u), .78 if not T_ else .16), 20 if not T_ else 29, lambda t, u, M: R(M, 9, 0, .8), 2.0, shake=.006)
