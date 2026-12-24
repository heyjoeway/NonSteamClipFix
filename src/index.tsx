import { addEventListener, callable, definePlugin, removeEventListener, toaster } from "@decky/api";
import { ButtonItem, Field, PanelSection, PanelSectionRow, ToggleField, staticClasses } from "@decky/ui";
import { useEffect, useState } from "react";
import { FaVideo } from "react-icons/fa";
import { DEFAULT_SECONDS, saveClip, steamClipSeconds } from "./steam";
import { Update, findUpdate, installUpdate } from "./update";

interface Settings { enabled: boolean }

const getSettings = callable<[], Settings>("get_settings");
const setSettings = callable<[settings: Settings], Settings>("set_settings");
const backendLog = callable<[message: string], void>("log");
const log = (message: string) => { backendLog(message).catch(() => {}); };
const messageOf = (e: unknown) => e instanceof Error ? e.message : String(e);

let busy = false;

/** `truncated` is the cut-off ID from Steam's log, or undefined for whatever is being recorded. */
async function saveAndNotify(truncated?: number) {
  if (busy) return;
  busy = true;
  try {
    const clip = await saveClip(truncated, log);
    toaster.toast({ title: "Clip saved", body: `${clip.title}: last ${clip.seconds} seconds` });
  } catch (e) {
    const message = messageOf(e);
    log(`Failed: ${message}`);
    toaster.toast({ title: "Clip not saved", body: message });
  } finally {
    busy = false;
  }
}

function Content() {
  const [settings, update] = useState<Settings | null>(null);
  const [saving, setSaving] = useState(false);
  const [newVersion, setNewVersion] = useState<Update>();
  useEffect(() => {
    getSettings().then(update);
    findUpdate().then(setNewVersion).catch((e) => log(`Update check failed: ${messageOf(e)}`));
  }, []);
  if (!settings) return null;
  const seconds = steamClipSeconds();

  const change = async (patch: Partial<Settings>) => update(await setSettings({ ...settings, ...patch }));
  const save = async () => {
    setSaving(true);
    await saveAndNotify();
    setSaving(false);
  };
  const install = () => installUpdate(newVersion!).catch((e) => {
    log(`Update failed: ${messageOf(e)}`);
    toaster.toast({ title: "Couldn't update", body: messageOf(e) });
  });

  return (
    <PanelSection>
      <PanelSectionRow>
        <ToggleField label="Fix save clip shortcut" description="Saves the clip when Steam fails to in a non-Steam game"
          checked={settings.enabled} onChange={(enabled) => change({ enabled })} />
      </PanelSectionRow>
      <PanelSectionRow>
        <Field label="Clip length" description={seconds ? "Set in Steam's Game Recording settings" : "Couldn't read Steam's setting"}>
          {seconds ?? DEFAULT_SECONDS} seconds
        </Field>
      </PanelSectionRow>
      <PanelSectionRow>
        <ButtonItem layout="below" disabled={saving} onClick={save}>{saving ? "Saving…" : "Save clip now"}</ButtonItem>
      </PanelSectionRow>
      {newVersion && (
        <PanelSectionRow>
          <ButtonItem layout="below" onClick={install}>Update to {newVersion.version}</ButtonItem>
        </PanelSectionRow>
      )}
    </PanelSection>
  );
}

export default definePlugin(() => {
  const listener = addEventListener<[id: number]>("clip_failed", (id) => { saveAndNotify(id); });
  return {
    name: "Non-Steam Clip Fix",
    titleView: <div className={staticClasses.Title}>Non-Steam Clip Fix</div>,
    content: <Content />,
    icon: <FaVideo />,
    onDismount: () => removeEventListener("clip_failed", listener),
  };
});
