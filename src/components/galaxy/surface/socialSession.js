// A panel keeps the identity it opened on. Its target and options are checked
// again on submission; neither an old prompt nor a changed aim can speak remotely.
export function createSocialSession({ life, target, context, allowed, emit, onOpen, onClose, onReply }) {
  let actor = null;
  let offered = '';
  let shown = '';
  const current = () => {
    if (!allowed()) return null;
    const tg = target();
    if (tg?.kind !== 'talk') return null;
    const options = life.socialOptions(tg.actor, context());
    return options.length ? { actor: tg.actor, person: { key: tg.actor.key, name: tg.actor.spec.name ?? tg.actor.spec.kind }, options } : null;
  };
  function close() {
    if (!actor) return;
    actor = null;
    shown = '';
    onClose();
    emit({ type: 'socialChoices', person: null, options: [] });
  }
  return {
    get active() { return Boolean(actor); },
    update() {
      const now = current();
      const payload = now ? { person: now.person, options: now.options } : { person: null, options: [] };
      const stamp = JSON.stringify(payload);
      if (stamp !== offered) {
        offered = stamp;
        emit({ type: 'socialOffer', ...payload });
      }
      if (!actor) return;
      if (!now || now.actor !== actor) close();
      else if (stamp !== shown) {
        shown = stamp;
        emit({ type: 'socialChoices', ...payload });
      }
    },
    open() {
      if (actor) return false;
      const now = current();
      if (!now || !life.engage(now.actor, context())) return false;
      actor = now.actor;
      shown = JSON.stringify({ person: now.person, options: now.options });
      onOpen();
      emit({ type: 'socialChoices', person: now.person, options: now.options });
      return true;
    },
    choose(intent, key) {
      const now = current();
      if (!actor || !now || now.actor !== actor || actor.key !== key || !now.options.some((o) => o.intent === intent)) return false;
      const line = life.social(actor, intent, context());
      if (!line) return false;
      onReply(actor, line);
      close();
      return true;
    },
    close,
  };
}
