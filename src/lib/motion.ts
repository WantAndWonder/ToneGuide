// Only measure while an optional animation is active. Direct manipulation
// (pinch, wheel, pan and split) never depends on a tween.
export function guardMotion(root: HTMLElement) {
  const budget = 1000 / 24
  let frame = 0
  function sample() {
    if (frame || root.classList.contains('low-motion') || document.hidden) return
    let prior = 0
    function tick(time: number) {
      frame = 0
      if (document.hidden) return
      if (prior && time - prior > budget) {
        root.classList.add('low-motion')
        return
      }
      prior = time
      if (root.getAnimations({ subtree: true }).some((a) => a.playState === 'running')) {
        frame = requestAnimationFrame(tick)
      }
    }
    frame = requestAnimationFrame(tick)
  }
  root.addEventListener('transitionrun', sample)
  root.addEventListener('animationstart', sample)
}
