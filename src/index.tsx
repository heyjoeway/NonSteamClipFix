import { addEventListener, callable, definePlugin, removeEventListener, toaster } from "@decky/api";
import { ButtonItem, DropdownItem, PanelSection, PanelSectionRow, ToggleField, staticClasses } from "@decky/ui";
import { useEffect, useState } from "react";
import { FaVideo } from "react-icons/fa";
import { saveClip } from "./steam";

interface Settings { enabled: boolean; seconds: number }

const getSettings = callable<[], Settings>("get_settings");
const setSettings = callable<[settings: Settings], Settings>("set_settings");
const backendLog = callable<[message: string], void>("log");
const log = (message: string) => { backendLog(message).catch(() => {}); };

const LENGTHS = [
  { data: 15, label: "15 seconds" },
  { data: 30, label: "30 seconds" },
  { data: 60, label: "1 minute" },
  { data: 120, label: "2 minutes" },
  { data: 300, label: "5 minutes" },
];

let busy = false;

/** `truncated` is the cut-off ID from Steam's log, or undefined for whatever is being recorded. */
async function saveAndNotify(truncated?: number) {
  if (busy) return;
  busy = true;
  try {
    const { seconds } = await getSettings();
    const clip = await saveClip(seconds, truncated, log);
    toaster.toast({ title: "Clip saved", body: `${clip.title}: last ${clip.seconds} seconds` });
  } catch (e) {
    const message = e instanceof Error ? e.message : String(e);
    log(`Failed: ${message}`);
    toaster.toast({ title: "Clip not saved", body: message });
  } finally {
    busy = false;
  }
}

function Content() {
  const [settings, update] = useState<Settings | null>(null);
  const [saving, setSaving] = useState(false);
  useEffect(() => { getSettings().then(update); }, []);
  if (!settings) return null;

  const change = async (patch: Partial<Settings>) => update(await setSettings({ ...settings, ...patch }));
  const save = async () => {
    setSaving(true);
    await saveAndNotify();
    setSaving(false);
  };

  return (
    <PanelSection>
      <PanelSectionRow>
        <ToggleField label="Fix save clip shortcut" description="Saves the clip when Steam fails to in a non-Steam game"
          checked={settings.enabled} onChange={(enabled) => change({ enabled })} />
      </PanelSectionRow>
      <PanelSectionRow>
        <DropdownItem label="Clip length" rgOptions={LENGTHS} selectedOption={settings.seconds}
          onChange={(option) => change({ seconds: option.data })} />
      </PanelSectionRow>
      <PanelSectionRow>
        <ButtonItem layout="below" disabled={saving} onClick={save}>{saving ? "Saving…" : "Save clip now"}</ButtonItem>
      </PanelSectionRow>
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
