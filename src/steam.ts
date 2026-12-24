// window.g_GRS is the store behind Steam's own recording panel. Running recordings
// only exist there: the GetTimelinesForApp request returns finished ones.

interface Recording { start_offset_ms: string; duration_ms: string }
interface TimelineMetadata { game_id: string; date_recorded: number; recordings: Recording[] }
interface TimelineLoader {
  GetGameID(): string;
  GetTimelineMetadata(id: string): { metadata: TimelineMetadata } | undefined;
  GetRunningTimelineDurationMS(id: string): number;
  m_mapRunningTimelines?: Map<string, { m_runningRecording: Recording | null }>;
}
interface Position { timeline_id: string; offset_ms: string }
interface RecordingStore {
  m_mapActiveTimelines: Map<string, { loader: TimelineLoader }>;
  SaveClip(gameID: string, sourceClip: string | undefined, name: string, start: Position, end: Position,
    temporary: boolean, forceThumbnail: boolean): Promise<{ result: number; clipSummary?: { clip_id: string; duration_ms: string } }>;
}

const RESULT_OK = 1;
export const DEFAULT_SECONDS = 30;
// Steam writes recordings in 3 second pieces and refuses a clip that ends in an unfinished one.
const RETRY_MS = 1000;
const WAIT_ATTEMPTS = 6;

const shortAppID = (gameID: string) => Number(BigInt(gameID) >> BigInt(32));
const isShortcut = (gameID: string) => ((BigInt(gameID) >> BigInt(24)) & BigInt(0xff)) === BigInt(2);

/** Steam cuts a non-Steam game's ID to 24 bits, so compare only those. */
export const matchesTruncated = (gameID: string, truncated: number) =>
  isShortcut(gameID) && (shortAppID(gameID) & 0xffffff) === (truncated & 0xffffff);

const nameOf = (gameID: string): string => {
  const appID = isShortcut(gameID) ? shortAppID(gameID) : Number(BigInt(gameID) & BigInt(0xffffff));
  return (window as any).appStore?.GetAppOverviewByAppID?.(appID)?.display_name ?? "this game";
};

const ms = (value: string | number | undefined) => Math.round(Number(value ?? 0)) || 0;
const sleep = (time: number) => new Promise((resolve) => setTimeout(resolve, time));

function runningTimelines(store: RecordingStore) {
  return Array.from(store.m_mapActiveTimelines, ([id, { loader }]) => {
    const metadata = loader.GetTimelineMetadata(id)?.metadata;
    const recordings = metadata?.recordings ?? [];
    return {
      id,
      gameID: metadata?.game_id ?? loader.GetGameID(),
      started: metadata?.date_recorded ?? 0,
      recording: recordings[recordings.length - 1] as Recording | undefined,
      live: !!loader.m_mapRunningTimelines?.get(id)?.m_runningRecording,
      now: ms(loader.GetRunningTimelineDurationMS(id)),
    };
  }).sort((a, b) => Number(b.live) - Number(a.live) || b.started - a.started);
}

/** The clip length from Steam's own Game Recording settings, or undefined if it can't be read. */
export function steamClipSeconds(): number | undefined {
  const settings = (window as any).settingsStore?.m_ClientSettings;
  const setting = settings?.gamerecording_ic_seconds;
  const seconds = Number(typeof setting === "function" ? setting.call(settings) : setting);
  return seconds > 0 ? seconds : undefined;
}

/** Saves the end of the running recording, up to the moment this is called. */
export async function saveClip(truncated: number | undefined, log: (message: string) => void) {
  const store = (window as any).g_GRS as RecordingStore | undefined;
  if (!store?.m_mapActiveTimelines) throw new Error("Steam's recorder wasn't found. A Steam update may have moved it.");

  const setting = steamClipSeconds();
  if (!setting) log(`Couldn't read Steam's clip length, using ${DEFAULT_SECONDS} seconds`);
  const seconds = setting ?? DEFAULT_SECONDS;

  const recorded = runningTimelines(store).filter((t) => t.recording);
  const target = recorded.find((t) => truncated === undefined || matchesTruncated(t.gameID, truncated));
  if (!target) throw new Error(recorded.length ? `Steam is recording ${nameOf(recorded[0].gameID)} instead.` : "Steam isn't recording a game.");

  const { id, gameID, live, now } = target;
  const begin = ms(target.recording!.start_offset_ms);
  const latest = live ? now : begin + ms(target.recording!.duration_ms);
  const title = nameOf(gameID);

  const attempt = async (end: number) => {
    const start = Math.max(begin, end - seconds * 1000);
    if (end - start < 1000) return null;
    const { result, clipSummary } = await store.SaveClip(gameID, undefined, title,
      { timeline_id: id, offset_ms: String(start) }, { timeline_id: id, offset_ms: String(end) }, false, false);
    log(`${start}-${end} ms of ${id}: result ${result} ${clipSummary?.clip_id ?? ""}`);
    return result === RESULT_OK ? { title, seconds: Math.round((ms(clipSummary?.duration_ms) || end - start) / 1000) } : null;
  };

  for (let i = 0; i < WAIT_ATTEMPTS; i++) {
    if (i > 0) await sleep(RETRY_MS);
    const clip = await attempt(latest);
    if (clip) return clip;
  }
  const clip = await attempt(latest - 4000);
  if (clip) return clip;
  throw new Error("Steam wouldn't save the clip. Try again in a moment.");
}
