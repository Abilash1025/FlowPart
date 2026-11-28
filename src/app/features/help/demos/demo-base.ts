/**
 * Shared look and animation helpers for the "How it works" demos.
 *
 * Every demo is a looping picture that lasts DEMO_SECONDS. The normal (resting) style of each element is its
 * FINISHED look, so when a person asks for reduced motion (animations off) they still see a complete picture.
 */
export const DEMO_SECONDS = 9;

export const DEMO_BASE = `
  :host {
    display: block;
    width: 100%;
    height: 100%;
  }
  * {
    box-sizing: border-box;
  }
  .box {
    position: relative;
    width: 100%;
    height: 100%;
    display: flex;
    flex-direction: column;
    justify-content: center;
    gap: 14px;
    padding: 22px;
    animation: fp-box ${DEMO_SECONDS}s ease-in-out infinite;
  }
  @keyframes fp-box {
    0% { opacity: 0; }
    5%, 92% { opacity: 1; }
    100% { opacity: 0; }
  }
  .pane {
    background: #ffffff;
    border: 1px solid var(--fp-border);
    border-radius: 14px;
    box-shadow: var(--fp-shadow-elev-1);
  }
  .line {
    display: flex;
    align-items: center;
    gap: 10px;
    padding: 10px 14px;
    min-width: 0;
  }
  .circle {
    width: 20px;
    height: 20px;
    border-radius: 50%;
    border: 2px solid var(--fp-border-strong);
    background: #ffffff;
    flex-shrink: 0;
    display: inline-flex;
    align-items: center;
    justify-content: center;
    color: #ffffff;
  }
  .name {
    font-size: 14px;
    font-weight: 650;
    color: var(--fp-text-primary);
    position: relative;
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
  }
  .due {
    margin-left: auto;
    font-size: 12px;
    font-weight: 700;
    color: var(--fp-text-secondary);
    white-space: nowrap;
  }
  .chip {
    display: inline-flex;
    align-items: center;
    gap: 5px;
    padding: 3px 10px;
    border-radius: 999px;
    background: var(--fp-primary-soft);
    color: var(--fp-primary);
    font-size: 12px;
    font-weight: 700;
  }
  .prio {
    width: 8px;
    height: 8px;
    border-radius: 50%;
    background: #d18b28;
    flex-shrink: 0;
  }
  .caption {
    text-align: center;
    font-size: 12.5px;
    font-weight: 700;
    color: var(--fp-primary);
  }
  @media (prefers-reduced-motion: reduce) {
    * {
      animation: none !important;
    }
  }
  :host-context(.fp-demo-paused) * {
    animation-play-state: paused !important;
  }
`;
