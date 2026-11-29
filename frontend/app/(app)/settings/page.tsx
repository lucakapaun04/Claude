"use client";

import { useRef, useState } from "react";
import { Badge, Button, Card, CardHeader, Empty, ErrorNote, Field, Input, KeyValue, PageHeader, StatusBadge, Tabs, Toggle, cx } from "@/components/ui";
import { api, useApi } from "@/lib/api";
import { dateTime, relTime, titleCase } from "@/lib/format";
import type { Permission, ReferenceProject, RobloxState, SecretInfo, SettingsDoc } from "@/lib/types";

type TabId = "roblox" | "style" | "ai" | "autonomy" | "permissions" | "security";
const TABS: { id: TabId; label: string }[] = [
  { id: "roblox", label: "Roblox" },
  { id: "style", label: "Style reference" },
  { id: "ai", label: "AI provider" },
  { id: "autonomy", label: "Autonomy & portfolio" },
  { id: "permissions", label: "Agent permissions" },
  { id: "security", label: "Security" },
];

function useAction() {
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<unknown>(null);
  const [ok, setOk] = useState<string | null>(null);
  const run = async (fn: () => Promise<unknown>, success?: string) => {
    setBusy(true);
    setErr(null);
    setOk(null);
    try {
      await fn();
      if (success) setOk(success);
    } catch (e) {
      setErr(e);
    } finally {
      setBusy(false);
    }
  };
  return { busy, err, ok, run };
}

function Saved({ text }: { text: string | null }) {
  return text ? <span className="text-[12.5px] text-ok">{text}</span> : null;
}

function RobloxTab() {
  const { data, mutate } = useApi<RobloxState>("/api/roblox", { refreshInterval: 10000 });
  const [group, setGroup] = useState("");
  const [groupName, setGroupName] = useState("");
  const [key, setKey] = useState("");
  const [slot, setSlot] = useState({ universe_id: "", root_place_id: "", label: "" });
  const community = useAction();
  const apiKey = useAction();
  const slots = useAction();

  return (
    <div className="space-y-5">
      <Card>
        <CardHeader
          title="Community (group)"
          hint="Every experience the factory touches must be owned by this community. User-owned experiences are refused, always."
          action={data?.community && <StatusBadge status={data.community.status} />}
        />
        <div className="space-y-4 px-5 pb-5">
          {data?.community && (
            <KeyValue
              items={[
                ["Group ID", <span key="g" className="num">{data.community.group_id}</span>],
                ["Name", data.community.group_name ?? "—"],
                ["Last verified", data.community.last_verified_at ? relTime(data.community.last_verified_at) : "never"],
                ...(data.community.last_error ? ([["Last error", <span key="e" className="text-danger">{data.community.last_error}</span>]] as [string, React.ReactNode][]) : []),
              ]}
            />
          )}
          <div className="grid gap-3 sm:grid-cols-[180px_1fr_auto] sm:items-end">
            <Field label="Group ID"><Input inputMode="numeric" placeholder="e.g. 34567890" value={group} onChange={(e) => setGroup(e.target.value)} /></Field>
            <Field label="Display name"><Input placeholder="Your community name" value={groupName} onChange={(e) => setGroupName(e.target.value)} /></Field>
            <Button
              loading={community.busy}
              disabled={!group}
              onClick={() => community.run(async () => { await api("/api/roblox/community", { method: "PUT", json: { group_id: Number(group), group_name: groupName || null } }); await mutate(); }, "Saved")}
            >
              Save community
            </Button>
          </div>
          <ErrorNote error={community.err} /><Saved text={community.ok} />
        </div>
      </Card>

      <StudioCard onVerify={() => mutate()} />

      <Card>
        <CardHeader
          title="Optional: Open Cloud API key"
          hint="Not needed: by default the factory works through Roblox Studio with your own login. Only add a key if you want publishing without Studio running (user-owned key of a community member; group keys cannot publish)."
        />
        <div className="space-y-3 px-5 pb-5">
          {data?.api_key && (
            <div className="flex items-center gap-2 text-[13px]">
              <Badge tone="ok">stored, encrypted</Badge>
              <span className="num text-muted">{data.api_key.hint} · fp {data.api_key.fingerprint}</span>
              <span className="text-muted">· set {relTime(data.api_key.rotated_at ?? data.api_key.created_at)}</span>
            </div>
          )}
          <div className="flex flex-col gap-2 sm:flex-row">
            <Input type="password" autoComplete="off" placeholder={data?.api_key ? "Paste a new key to rotate" : "Paste API key"} value={key} onChange={(e) => setKey(e.target.value)} />
            <Button
              variant="primary"
              loading={apiKey.busy}
              disabled={key.length < 8 || !data?.community}
              onClick={() => apiKey.run(async () => { await api("/api/roblox/api-key", { method: "PUT", json: { value: key } }); setKey(""); await mutate(); }, "Stored — verification queued")}
            >
              {data?.api_key ? "Rotate key" : "Store key"}
            </Button>
            <Button loading={apiKey.busy} disabled={!data?.api_key} onClick={() => apiKey.run(() => api("/api/roblox/verify", { method: "POST" }), "Verification queued")}>Verify now</Button>
          </div>
          <p className="text-[12px] text-muted">The key is encrypted at rest, never shown again, never logged and never placed in AI prompts.</p>
          <ErrorNote error={apiKey.err} /><Saved text={apiKey.ok} />
        </div>
      </Card>

      <Card>
        <CardHeader
          title="Community experiences"
          hint="Filled automatically: when a new game passes all gates, the factory opens it in Studio and asks you once to click File → Publish to Roblox As → your community (Roblox offers no API to create experiences). Every later update is automatic. Experiences of retired games are reused."
        />
        {data?.slots.length ? (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[620px] text-[13px]">
              <thead><tr className="text-left text-[12px] text-muted"><th className="px-5 py-2 font-normal">Experience</th><th className="px-3 py-2 font-normal">Universe / place</th><th className="px-3 py-2 font-normal">Owner</th><th className="px-3 py-2 font-normal">Ownership</th><th className="px-5 py-2" /></tr></thead>
              <tbody className="divide-y divide-line/70 border-t border-line/70">
                {data.slots.map((s) => (
                  <tr key={s.id}>
                    <td className="px-5 py-2">{s.label ?? "Untitled"} <span className="text-[12px] text-muted">· {s.environment}</span></td>
                    <td className="num px-3 py-2 text-muted">{s.universe_id} / {s.root_place_id}</td>
                    <td className="px-3 py-2 text-muted">{s.owner_type ? `${s.owner_type} ${s.owner_id}` : "unknown"}</td>
                    <td className="px-3 py-2">{s.ownership_ok ? <Badge tone="ok">community-owned</Badge> : <Badge tone={s.ownership_verified_at ? "danger" : "warn"}>{s.ownership_verified_at ? "rejected" : "unverified"}</Badge>}</td>
                    <td className="px-5 py-2 text-right">{!s.game_id && <Button size="sm" variant="ghost" onClick={() => slots.run(async () => { await api(`/api/roblox/slots/${s.id}`, { method: "DELETE" }); await mutate(); })}>Remove</Button>}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <p className="px-5 pb-3 text-[13px] text-muted">No experience slots registered.</p>
        )}
        <div className="grid gap-3 border-t border-line/70 px-5 py-4 sm:grid-cols-[1fr_1fr_1fr_auto] sm:items-end">
          <Field label="Universe ID"><Input inputMode="numeric" value={slot.universe_id} onChange={(e) => setSlot({ ...slot, universe_id: e.target.value })} /></Field>
          <Field label="Root place ID"><Input inputMode="numeric" value={slot.root_place_id} onChange={(e) => setSlot({ ...slot, root_place_id: e.target.value })} /></Field>
          <Field label="Label"><Input value={slot.label} onChange={(e) => setSlot({ ...slot, label: e.target.value })} /></Field>
          <Button
            loading={slots.busy}
            disabled={!slot.universe_id || !slot.root_place_id}
            onClick={() => slots.run(async () => { await api("/api/roblox/slots", { method: "POST", json: { universe_id: Number(slot.universe_id), root_place_id: Number(slot.root_place_id), label: slot.label || null } }); setSlot({ universe_id: "", root_place_id: "", label: "" }); await mutate(); }, "Added — ownership check queued")}
          >
            Add slot
          </Button>
        </div>
        <div className="px-5 pb-4"><ErrorNote error={slots.err} /><Saved text={slots.ok} /></div>
      </Card>
    </div>
  );
}

function Swatches({ colors }: { colors: string[] }) {
  return (
    <div className="flex flex-wrap gap-1.5">
      {colors.map((c) => (
        <span key={c} title={c} className="size-5 rounded-md border border-line" style={{ background: c }} />
      ))}
    </div>
  );
}

function StudioCard({ onVerify }: { onVerify: () => void }) {
  const { data: settings, mutate } = useApi<SettingsDoc>("/api/settings");
  const r = settings?.roblox as { access_mode: string; studio_exe: string | null; studio_mcp_command: string[] | null } | undefined;
  const act = useAction();
  const [exe, setExe] = useState<string | null>(null);
  if (!r) return null;
  const patch = (body: Record<string, unknown>) => act.run(async () => { await api("/api/settings/roblox", { method: "PATCH", json: body }); await mutate(); }, "Saved");
  return (
    <Card>
      <CardHeader
        title="Roblox Studio connection"
        hint="No API key needed. Keep Roblox Studio open on this computer and switch on Assistant → … → Manage MCP Servers → “Enable Studio as MCP server”. The factory then uses your own Studio login for play-tests, publishing and analytics, limited to the scopes you allow per game in Studio’s MCP Permissions tab."
      />
      <div className="space-y-4 px-5 pb-5">
        <div className="grid gap-3 sm:grid-cols-[200px_1fr] sm:items-end">
          <Field label="Access">
            <select className="h-9 w-full rounded-lg border border-line bg-surface px-2 text-sm" value={r.access_mode} onChange={(e) => patch({ access_mode: e.target.value })}>
              <option value="auto">Studio (API key if stored)</option>
              <option value="studio_mcp">Studio only</option>
              <option value="api_key">API key only</option>
            </select>
          </Field>
          <Field label="Roblox Studio executable (optional, auto-detected)">
            <Input placeholder="auto-detect" defaultValue={r.studio_exe ?? ""} onChange={(e) => setExe(e.target.value)} onBlur={() => exe !== null && patch({ studio_exe: exe || null })} />
          </Field>
        </div>
        <Button loading={act.busy} onClick={() => act.run(async () => { await api("/api/roblox/verify", { method: "POST" }); onVerify(); }, "Check queued — see readiness")}>Check connection now</Button>
        <ErrorNote error={act.err} /><Saved text={act.ok} />
      </div>
    </Card>
  );
}

function StyleTab() {
  const { data, mutate } = useApi<{ references: ReferenceProject[]; guard: { ok: boolean; reasons: string[]; reference_name: string | null } }>("/api/references", { refreshInterval: 15000 });
  const fileRef = useRef<HTMLInputElement>(null);
  const checkRef = useRef<HTMLInputElement>(null);
  const [name, setName] = useState("Loot to Enchant");
  const [linkName, setLinkName] = useState("Loot to Enchant");
  const [linkPath, setLinkPath] = useState("");
  const upload = useAction();
  const check = useAction();
  const [report, setReport] = useState<{ score: number; passed: boolean; categories: { name: string; score: number; violations: string[] }[] } | null>(null);

  const doUpload = () =>
    upload.run(async () => {
      const f = fileRef.current?.files?.[0];
      if (!f) throw new Error("Choose a .rbxl/.rbxlx file or style JSON first.");
      const fd = new FormData();
      fd.append("name", name);
      fd.append("file", f);
      await api("/api/references", { method: "POST", body: fd });
      if (fileRef.current) fileRef.current.value = "";
      await mutate();
    }, "Imported");

  return (
    <div className="space-y-5">
      <Card>
        <CardHeader
          title="Style guard"
          hint="UI, animation and asset work is blocked unless exactly one reference project is active, its snapshot is on disk, unchanged and fresh."
          action={data && (data.guard.ok ? <Badge tone="ok">open · {data.guard.reference_name}</Badge> : <Badge tone="warn">blocked</Badge>)}
        />
        {data && !data.guard.ok && (
          <ul className="list-disc space-y-1 px-5 pb-4 pl-9 text-[13px] text-warn">{data.guard.reasons.map((r) => <li key={r}>{r}</li>)}</ul>
        )}
      </Card>

      <Card>
        <CardHeader
          title="Import a reference project"
          hint={
            <>
              Upload your saved project (e.g. Loot to Enchant, Snipe for Pets, Snipe for Animals) as <b>.rbxl</b> or <b>.rbxlx</b> exactly as Studio
              saves it, or the JSON from <code className="num">reference/export_style.luau</code>.
            </>
          }
        />
        <div className="grid gap-3 px-5 pb-5 sm:grid-cols-[1fr_1fr_auto] sm:items-end">
          <Field label="Name"><Input value={name} onChange={(e) => setName(e.target.value)} /></Field>
          <Field label="Snapshot file"><input ref={fileRef} type="file" accept=".rbxl,.rbxlx,.rbxm,.rbxmx,.json" className="block w-full text-[13px] text-muted file:mr-3 file:h-9 file:rounded-lg file:border file:border-line file:bg-surface file:px-3 file:text-ink" /></Field>
          <Button variant="primary" loading={upload.busy} onClick={doUpload}>Import & activate</Button>
        </div>
        <div className="px-5 pb-4"><ErrorNote error={upload.err} /><Saved text={upload.ok} /></div>
      </Card>

      <Card>
        <CardHeader
          title="…or link the file where it already is"
          hint="Point at your saved place on this computer, e.g. C:\Users\you\Downloads\Loot to Enchant.rbxl. The factory re-reads it automatically whenever you save it again in Studio, so the reference is always current."
        />
        <div className="grid gap-3 px-5 pb-5 sm:grid-cols-[1fr_2fr_auto] sm:items-end">
          <Field label="Name"><Input value={linkName} onChange={(e) => setLinkName(e.target.value)} /></Field>
          <Field label="Full file path"><Input placeholder="…/Downloads/Loot to Enchant.rbxl" value={linkPath} onChange={(e) => setLinkPath(e.target.value)} /></Field>
          <Button variant="primary" loading={upload.busy} disabled={!linkPath} onClick={() => upload.run(async () => { await api("/api/references/link", { method: "POST", json: { name: linkName, path: linkPath } }); await mutate(); }, "Linked")}>Link & activate</Button>
        </div>
      </Card>

      {data?.references.length ? (
        <div className="grid gap-4 md:grid-cols-2">
          {data.references.map((r) => (
            <Card key={r.id} className={cx(r.is_active && "border-ink/40")}>
              <CardHeader
                title={r.name}
                hint={`${r.source_type} · extracted ${relTime(r.profile_extracted_at)}`}
                action={r.is_active ? <Badge tone="ok">active</Badge> : <Button size="sm" onClick={() => upload.run(async () => { await api(`/api/references/${r.id}/activate`, { method: "POST" }); await mutate(); })}>Activate</Button>}
              />
              <div className="space-y-3 px-5 pb-5 text-[13px]">
                {r.summary && (
                  <>
                    <Swatches colors={r.summary.palette} />
                    <KeyValue items={[["Fonts", r.summary.fonts.join(", ") || "—"], ["GUI objects", r.summary.gui_objects], ["Tweens", r.summary.tweens]]} />
                  </>
                )}
                {r.last_error && <p className="text-[12.5px] text-warn">{r.last_error}</p>}
                <div className="flex gap-2">
                  <Button size="sm" variant="ghost" onClick={() => upload.run(async () => { await api(`/api/references/${r.id}/reimport`, { method: "POST" }); await mutate(); }, "Re-import queued")}>Re-import from disk</Button>
                  <Button size="sm" variant="ghost" onClick={() => confirm(`Remove reference '${r.name}'?`) && upload.run(async () => { await api(`/api/references/${r.id}`, { method: "DELETE" }); await mutate(); })}>Remove</Button>
                </div>
              </div>
            </Card>
          ))}
        </div>
      ) : null}

      <Card>
        <CardHeader title="Check a UI against the reference" hint="Upload any .rbxlx/.json UI export to see the conformance score Gate D will use." />
        <div className="flex flex-col gap-3 px-5 pb-5 sm:flex-row sm:items-center">
          <input ref={checkRef} type="file" accept=".rbxl,.rbxlx,.rbxm,.rbxmx,.json" className="block text-[13px] text-muted file:mr-3 file:h-9 file:rounded-lg file:border file:border-line file:bg-surface file:px-3 file:text-ink" />
          <Button
            loading={check.busy}
            onClick={() => check.run(async () => {
              const f = checkRef.current?.files?.[0];
              if (!f) throw new Error("Choose a file first.");
              const fd = new FormData();
              fd.append("file", f);
              setReport(await api("/api/references/check", { method: "POST", body: fd }));
            })}
          >
            Score it
          </Button>
        </div>
        <div className="px-5 pb-4"><ErrorNote error={check.err} /></div>
        {report && (
          <div className="border-t border-line/70 px-5 py-4 text-[13px]">
            <div className="mb-3 flex items-center gap-2">
              <span className="num text-[20px] font-semibold">{Math.round(report.score * 100)}%</span>
              {report.passed ? <Badge tone="ok">passes</Badge> : <Badge tone="danger">fails</Badge>}
            </div>
            <ul className="space-y-2">
              {report.categories.map((c) => (
                <li key={c.name}>
                  <div className="flex justify-between"><span>{titleCase(c.name)}</span><span className="num text-muted">{Math.round(c.score * 100)}%</span></div>
                  {c.violations.slice(0, 3).map((v) => <div key={v} className="text-[12px] text-muted">· {v}</div>)}
                </li>
              ))}
            </ul>
          </div>
        )}
      </Card>
    </div>
  );
}

function AiTab() {
  const { data: settings, mutate } = useApi<SettingsDoc>("/api/settings");
  const { data: secrets, mutate: mutateSecrets } = useApi<SecretInfo[]>("/api/secrets");
  const llm = settings?.llm as { provider: string; model: string; effort: string; api_key_secret: string; cli_path: string; cli_token_secret: string; server_side_fallbacks: boolean } | undefined;
  const [key, setKey] = useState("");
  const save = useAction();
  const test = useAction();
  if (!llm) return null;
  const cli = llm.provider === "claude_cli";
  const stored = secrets?.find((s) => s.name === (cli ? llm.cli_token_secret : llm.api_key_secret));
  const patch = (p: Record<string, unknown>) => save.run(async () => { await api("/api/settings/llm", { method: "PATCH", json: p }); await mutate(); }, "Saved");
  return (
    <Card>
      <CardHeader title="AI provider" hint="Agents use a provider interface, so the model or vendor can change without touching agents." />
      <div className="space-y-5 px-5 pb-5">
        <div className="grid gap-4 sm:grid-cols-3">
          <Field label="Provider">
            <select className="h-9 w-full rounded-lg border border-line bg-surface px-2 text-sm" value={llm.provider} onChange={(e) => patch({ provider: e.target.value })}>
              <option value="claude_cli">Claude subscription (Claude Code CLI)</option>
              <option value="anthropic">Claude API (pay as you go)</option>
            </select>
          </Field>
          <Field label="Model"><Input defaultValue={llm.model} onBlur={(e) => e.target.value !== llm.model && patch({ model: e.target.value })} /></Field>
          <Field label="Effort">
            <select className="h-9 w-full rounded-lg border border-line bg-surface px-2 text-sm" value={llm.effort} onChange={(e) => patch({ effort: e.target.value })}>
              {["low", "medium", "high", "xhigh", "max"].map((x) => <option key={x}>{x}</option>)}
            </select>
          </Field>
        </div>
        {cli ? (
          <div className="space-y-3 rounded-lg bg-surface-2 p-3.5 text-[13px]">
            <p className="leading-relaxed text-muted">
              Uses your normal Claude plan quota, no API credit. Install Claude Code on this computer and run <code className="num">claude</code> once to log in — that is all. Optionally store a token from <code className="num">claude setup-token</code> instead.
            </p>
            <Field label="CLI command"><Input defaultValue={llm.cli_path} onBlur={(e) => e.target.value !== llm.cli_path && patch({ cli_path: e.target.value })} /></Field>
          </div>
        ) : null}
        <div>
          <div className="mb-1.5 flex items-center gap-2 text-[12.5px] font-medium">
            {cli ? "Optional subscription token" : "API key"} {stored ? <Badge tone="ok">stored · {stored.hint}</Badge> : <Badge tone={cli ? "neutral" : "warn"}>{cli ? "using CLI login" : "missing"}</Badge>}
          </div>
          <div className="flex flex-col gap-2 sm:flex-row">
            <Input type="password" autoComplete="off" placeholder={cli ? "token from claude setup-token (optional)" : "sk-ant-api…"} value={key} onChange={(e) => setKey(e.target.value)} />
            <Button variant="primary" loading={save.busy} disabled={key.length < 8} onClick={() => save.run(async () => { await api(cli ? "/api/llm/cli-token" : "/api/llm/api-key", { method: "PUT", json: { value: key } }); setKey(""); await mutateSecrets(); }, "Stored")}>Store</Button>
            <Button loading={test.busy} onClick={() => test.run(() => api("/api/llm/test", { method: "POST" }), "Connection works")}>Test connection</Button>
          </div>
        </div>
        <ErrorNote error={save.err ?? test.err} /><Saved text={save.ok ?? test.ok} />
      </div>
    </Card>
  );
}

function AutonomyTab() {
  const { data: settings, mutate } = useApi<SettingsDoc>("/api/settings");
  const save = useAction();
  if (!settings) return null;
  const a = settings.autonomy as { mode: string; auto_publish_releases: boolean; auto_fund_campaigns: boolean };
  const p = settings.portfolio as { max_concurrent_games: number; preferred_genres: string[]; concept_policy: { allowed_genres: string[]; min_comparable_experiences: number; max_novelty: number } };
  const st = settings.style as { enforce: boolean; max_snapshot_age_hours: number; min_conformance_score: number };
  const patch = (key: string, body: Record<string, unknown>) => save.run(async () => { await api(`/api/settings/${key}`, { method: "PATCH", json: body }); await mutate(); }, "Saved");
  const togglePreferred = (g: string) => {
    const has = p.preferred_genres.includes(g);
    patch("portfolio", { preferred_genres: has ? p.preferred_genres.filter((x) => x !== g) : [...p.preferred_genres, g] });
  };

  return (
    <div className="space-y-5">
      <Card>
        <CardHeader title="Autonomy" hint="Your instruction: full permissions, bounded only by the weekly budget. Quality gates, budget limits, the emergency stop, the community rule and the style guard always apply." />
        <div className="space-y-3 px-5 pb-5 text-[13px]">
          <label className="flex items-center justify-between gap-4">
            <span><span className="font-medium">Full autonomy within budget</span><span className="block text-[12px] text-muted">Off = supervised: releases and campaign funding wait in the approval center.</span></span>
            <Toggle label="Full autonomy" checked={a.mode === "full_within_budget"} onChange={(v) => patch("autonomy", { mode: v ? "full_within_budget" : "supervised" })} />
          </label>
          <label className="flex items-center justify-between gap-4">
            <span><span className="font-medium">Publish releases automatically</span><span className="block text-[12px] text-muted">Only release candidates that pass every mandatory gate (A–D).</span></span>
            <Toggle label="Auto publish" checked={a.auto_publish_releases} onChange={(v) => patch("autonomy", { auto_publish_releases: v })} />
          </label>
          <label className="flex items-center justify-between gap-4">
            <span><span className="font-medium">Fund campaigns automatically</span><span className="block text-[12px] text-muted">Within the active budget period only.</span></span>
            <Toggle label="Auto fund" checked={a.auto_fund_campaigns} onChange={(v) => patch("autonomy", { auto_fund_campaigns: v })} />
          </label>
        </div>
      </Card>

      <Card>
        <CardHeader title="Concept policy" hint="No exotic ideas: every concept must belong to a proven genre and cite verifiable, currently successful comparable games." />
        <div className="space-y-4 px-5 pb-5">
          <div className="grid gap-4 sm:grid-cols-3">
            <Field label="Max simultaneous games"><Input inputMode="numeric" defaultValue={p.max_concurrent_games} onBlur={(e) => Number(e.target.value) !== p.max_concurrent_games && patch("portfolio", { max_concurrent_games: Number(e.target.value) })} /></Field>
            <Field label="Min. comparable successful games"><Input inputMode="numeric" defaultValue={p.concept_policy.min_comparable_experiences} onBlur={(e) => patch("portfolio", { concept_policy: { ...p.concept_policy, min_comparable_experiences: Number(e.target.value) } })} /></Field>
            <Field label="Max novelty (0 = clone, 1 = exotic)"><Input inputMode="decimal" defaultValue={p.concept_policy.max_novelty} onBlur={(e) => patch("portfolio", { concept_policy: { ...p.concept_policy, max_novelty: Number(e.target.value) } })} /></Field>
          </div>
          <div>
            <div className="mb-2 text-[12.5px] font-medium">Preferred genres <span className="font-normal text-muted">(none selected = all proven genres)</span></div>
            <div className="flex flex-wrap gap-1.5">
              {p.concept_policy.allowed_genres.map((g) => (
                <button key={g} onClick={() => togglePreferred(g)} className={cx("rounded-md border px-2 py-1 text-[12.5px] transition-colors", p.preferred_genres.includes(g) ? "border-ink bg-ink text-bg" : "border-line text-muted hover:text-ink")}>
                  {titleCase(g)}
                </button>
              ))}
            </div>
          </div>
        </div>
      </Card>

      <Card>
        <CardHeader title="Style enforcement" />
        <div className="grid gap-4 px-5 pb-5 sm:grid-cols-3">
          <label className="flex items-center justify-between gap-4 text-[13px] sm:col-span-1">
            <span className="font-medium">Enforce reference style</span>
            <Toggle label="Enforce" checked={st.enforce} onChange={(v) => patch("style", { enforce: v })} />
          </label>
          <Field label="Snapshot max age (hours)"><Input inputMode="numeric" defaultValue={st.max_snapshot_age_hours} onBlur={(e) => patch("style", { max_snapshot_age_hours: Number(e.target.value) })} /></Field>
          <Field label="Min. conformance score"><Input inputMode="decimal" defaultValue={st.min_conformance_score} onBlur={(e) => patch("style", { min_conformance_score: Number(e.target.value) })} /></Field>
        </div>
      </Card>
      <ErrorNote error={save.err} /><Saved text={save.ok} />
    </div>
  );
}

function PermissionsTab() {
  const { data, mutate } = useApi<Permission[]>("/api/permissions");
  const save = useAction();
  const byAgent = new Map<string, Permission[]>();
  data?.forEach((p) => byAgent.set(p.agent, [...(byAgent.get(p.agent) ?? []), p]));
  return (
    <Card>
      <CardHeader title="Agent permissions" hint="Default-deny. An agent can only perform the actions listed for it. Money and publishing are additionally guarded by the ledger, gates and ownership checks." />
      {!data?.length ? <Empty title="No permissions loaded" /> : (
        <div className="divide-y divide-line/70 border-t border-line/70">
          {[...byAgent.entries()].map(([agent, perms]) => (
            <div key={agent} className="px-5 py-3">
              <div className="mb-2 text-[13px] font-medium">{titleCase(agent)}</div>
              <div className="flex flex-wrap gap-2">
                {perms.map((p) => (
                  <label key={p.action} className="flex items-center gap-2 rounded-lg border border-line px-2.5 py-1.5 text-[12.5px]">
                    <Toggle label={p.action} checked={p.allowed} disabled={save.busy} onChange={(v) => save.run(async () => { await api("/api/permissions", { method: "PUT", json: { ...p, allowed: v } }); await mutate(); })} />
                    <span className={cx("num", !p.allowed && "text-faint line-through")}>{p.action}</span>
                  </label>
                ))}
              </div>
            </div>
          ))}
        </div>
      )}
      <div className="px-5 pb-4"><ErrorNote error={save.err} /></div>
    </Card>
  );
}

function SecurityTab() {
  const { data: secrets, mutate } = useApi<SecretInfo[]>("/api/secrets");
  const del = useAction();
  return (
    <Card>
      <CardHeader title="Stored credentials" hint="Encrypted with the server master key (FACTORY_MASTER_KEY). Values cannot be read back through the dashboard — only replaced or deleted." />
      {!secrets?.length ? <Empty title="No credentials stored" /> : (
        <ul className="divide-y divide-line/70 border-t border-line/70">
          {secrets.map((s) => (
            <li key={s.id} className="flex flex-wrap items-center gap-3 px-5 py-2.5 text-[13px]">
              <span className="font-medium">{s.name}</span>
              <Badge>{s.kind}</Badge>
              <span className="num text-muted">{s.hint} · fp {s.fingerprint}</span>
              <span className="text-muted">· {dateTime(s.rotated_at ?? s.created_at)}</span>
              <Button size="sm" variant="danger" className="ml-auto" loading={del.busy} onClick={() => confirm(`Delete credential '${s.name}'? Dependent integrations stop working.`) && del.run(async () => { await api(`/api/secrets/${s.name}`, { method: "DELETE" }); await mutate(); })}>Delete</Button>
            </li>
          ))}
        </ul>
      )}
      <div className="px-5 pb-4"><ErrorNote error={del.err} /></div>
    </Card>
  );
}

export default function SettingsPage() {
  const [tab, setTab] = useState<TabId>("roblox");
  return (
    <>
      <PageHeader title="Settings" description="Integrations, credentials, autonomy limits and permissions. Every change is written to the audit log." />
      <div className="mb-5"><Tabs tabs={TABS} value={tab} onChange={setTab} /></div>
      {tab === "roblox" && <RobloxTab />}
      {tab === "style" && <StyleTab />}
      {tab === "ai" && <AiTab />}
      {tab === "autonomy" && <AutonomyTab />}
      {tab === "permissions" && <PermissionsTab />}
      {tab === "security" && <SecurityTab />}
    </>
  );
}
