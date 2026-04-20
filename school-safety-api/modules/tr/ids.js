let globalSequence = 0;

function buildId(prefix) {
  globalSequence += 1;
  return [
    prefix,
    Date.now().toString(36),
    process.pid.toString(36),
    globalSequence.toString(36).padStart(4, "0")
  ].join("_");
}

function createIdFactory() {
  const counters = new Map();

  return function nextId(prefix) {
    const current = counters.get(prefix) || 0;
    const next = current + 1;
    counters.set(prefix, next);
    return `${prefix}_${next.toString().padStart(4, "0")}`;
  };
}

module.exports = {
  buildId,
  createIdFactory
};
