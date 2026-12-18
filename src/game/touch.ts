export function useTouchControls(): boolean {
  const mode = new URLSearchParams(location.search).get('toque');
  if (mode === '1') return true;
  if (mode === '0') return false;
  return matchMedia('(pointer: coarse)').matches && navigator.maxTouchPoints > 0;
}

export function joystickDelta(dx: number, dy: number, radius: number) {
  const magnitude = Math.hypot(dx, dy);
  const deadZone = radius * .12;
  if (magnitude <= deadZone) return {x: 0, y: 0};
  const force = Math.min(1, (magnitude - deadZone) / (radius - deadZone));
  return { x: force * dx / magnitude, y: force * dy / magnitude };
}

export class TouchState {
  x = 0; y = 0;
  fire = false; aim = false; interact = false; private tap = false;
  pressInteract() { this.interact = true; this.tap = true; }
  readInteract() {
    const active = this.interact || this.tap;
    this.tap = false;
    return active;
  }
  reset() {
    this.x = this.y = 0;
    this.fire = this.aim = this.interact = this.tap = false;
  }
}
