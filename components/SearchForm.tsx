export function SearchForm({ compact = false }: { compact?: boolean }) {
  return (
    <form action="/go" method="get" className={`flex w-full gap-2 ${compact ? '' : 'flex-col sm:flex-row'}`}>
      <label htmlFor="q" className="sr-only">
        wallet address or ens name
      </label>
      <input
        id="q"
        name="q"
        required
        autoComplete="off"
        autoCapitalize="off"
        spellCheck={false}
        placeholder="0x… or name.eth"
        className="keep-case min-w-0 flex-1 rounded-full border-2 border-white bg-white px-5 py-3 text-base text-poidh-ink placeholder:text-poidh-ink/50 shadow-[3px_3px_0_rgb(13_27_46/0.4)]"
      />
      <button type="submit" className="btn btn-red text-base">
        see my wrapped →
      </button>
    </form>
  );
}
