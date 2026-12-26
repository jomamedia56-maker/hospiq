import { useCallback, useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import {
  Activity, Bell, BookOpen, Building2, CheckCircle2, ChevronDown, ChevronLeft,
  ChevronRight, CreditCard, FileText, Globe, LayoutDashboard, LifeBuoy, LogOut,
  Mail, Menu, Palette, RefreshCw, Search, Settings, ShieldCheck, SlidersHorizontal,
  Users, X, AlertTriangle, Save, Eye, ExternalLink, Megaphone, ClipboardList
} from "lucide-react";
import { supabase } from "../lib/supabase";
import { apiRequest } from "../lib/api";
import "./AdminDashboard.css";

const NAV = [
  { group: "PLATFORM", items: [
    ["overview", "Overview", LayoutDashboard],
    ["hotels", "Hotel workspaces", Building2],
    ["payments", "Licence payments", CreditCard],
    ["staff", "People & access", Users]
  ]},
  { group: "WEBSITE", items: [
    ["home", "Homepage editor", Globe],
    ["pages", "Pages & content", FileText],
    ["faqs", "FAQs", BookOpen],
    ["branding", "Branding & SEO", Palette]
  ]},
  { group: "OPERATIONS", items: [
    ["settings", "Platform settings", Settings],
    ["emails", "Email templates", Mail],
    ["announcements", "Announcements", Megaphone],
    ["support", "Support contacts", LifeBuoy],
    ["audit", "Audit log", ClipboardList]
  ]}
];

const DEFAULT_HOME = {
  hero_eyebrow: "THE SMARTER WAY TO MANAGE HOSPITALITY",
  hero_title: "Hospitality management, brought together.",
  hero_description: "From room management to reservations, guest information and daily hotel operations, HOSPIQ helps bring essential hotel activities into one organised digital workspace.",
  hero_note: "7-day free trial for every registered hotel workspace.",
  about_eyebrow: "INTRODUCING HOSPIQ",
  about_title: "Hotel management should feel more organised.",
  about_description: "Hospitality businesses handle many moving parts every day. HOSPIQ brings essential hotel activities into one place.",
  pricing_title: "Start with 7 days on us.",
  pricing_description: "Explore your HOSPIQ hotel workspace with a 7-day free trial. After the trial, activate your hotel workspace with a one-time payment.",
  footer_tagline: "Every Stay. Every Detail. Under Control.",
  footer_description: "A smarter approach to hotel operations and hospitality management.",
  hospitality_title: "Technology supports the operation. People create the experience.",
  hospitality_description: "Hospitality goes beyond providing a room or a place to stay. It is about comfort, service, attention, cleanliness, communication and the memories guests take home.",
  benefits_title: "A more organised way to run your hotel.",
  benefits_description: "Built to help hospitality businesses move towards clearer, more connected day-to-day operations.",
  quotes_title: "Hospitality is an experience.",
  quotes_description: "Thoughts that remind us what great hospitality is all about.",
  final_title: "Bring your hotel operations together with HOSPIQ.",
  final_description: "Take a step towards a more organised hospitality operation. Create your hotel workspace today.",
  features_json: "",
  faqs_json: ""
};

const money = (value, currency = "USD") => {
  try { return new Intl.NumberFormat("en", { style: "currency", currency, maximumFractionDigits: 2 }).format(Number(value || 0)); }
  catch { return `${currency} ${value || 0}`; }
};

export default function AdminDashboard() {
  const navigate = useNavigate();
  const [tab, setTab] = useState("overview");
  const [collapsed, setCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [stats, setStats] = useState({});
  const [hotels, setHotels] = useState([]);
  const [settings, setSettings] = useState([]);
  const [content, setContent] = useState(DEFAULT_HOME);
  const [contentPublished, setContentPublished] = useState(false);
  const [templates, setTemplates] = useState([]);
  const [announcements, setAnnouncements] = useState([]);
  const [audit, setAudit] = useState([]);
  const [search, setSearch] = useState("");
  const [supportForm, setSupportForm] = useState({email:"",phone:"",whatsapp:""});
  const [brandForm, setBrandForm] = useState({name:"HOSPIQ",powered_by:"JOMA'S MEDIA",primary_color:"#003BFF",secondary_color:"#FFD524",meta_title:"HOSPIQ | Hotel Management Software",meta_description:"A smarter approach to hotel operations."});
  const [licenceForm, setLicenceForm] = useState({currency:"USD",amount:100,trial_days:7,grace_days:0});
  const [platformForm, setPlatformForm] = useState({maintenance_mode:false,maintenance_message:"HOSPIQ is undergoing scheduled maintenance."});
  const [registrationEnabled, setRegistrationEnabled] = useState(true);
  const [announcementForm, setAnnouncementForm] = useState({title:"",message:"",audience:"all",status:"draft"});

  const load = useCallback(async (quiet = false) => {
    quiet ? setRefreshing(true) : setLoading(true);
    setError("");
    try {
      const [overview, hotelData, settingData, cms, emailData, announcementData, auditData] = await Promise.all([
        apiRequest("/api/admin/overview"),
        apiRequest("/api/admin/hotels"),
        apiRequest("/api/admin/settings"),
        apiRequest("/api/admin/content"),
        apiRequest("/api/admin/email-templates"),
        apiRequest("/api/admin/announcements"),
        apiRequest("/api/admin/audit")
      ]);
      setStats(overview.stats || {});
      setHotels(hotelData.hotels || []);
      const rows = settingData.settings || [];
      setSettings(rows);
      const value = key => rows.find(x => x.setting_key === key)?.setting_value || {};
      setRegistrationEnabled(value("registration").enabled !== false);
      setPlatformForm({maintenance_mode:value("platform").maintenance_mode === true,maintenance_message:value("platform").maintenance_message || ""});
      setLicenceForm({currency:value("licensing").currency || "USD",amount:value("licensing").amount ?? 100,trial_days:value("licensing").trial_days ?? 7,grace_days:value("licensing").grace_days ?? 0});
      setSupportForm({email:value("support").email || "",phone:value("support").phone || "",whatsapp:value("support").whatsapp || ""});
      setBrandForm({...brandForm,...value("branding")});
      if (cms.content) setContent({...DEFAULT_HOME,...cms.content});
      setContentPublished(!!cms.is_published);
      setTemplates(emailData.templates || []);
      setAnnouncements(announcementData.announcements || []);
      setAudit(auditData.logs || []);
    } catch (e) { setError(e.message || "Unable to load platform data."); }
    finally { setLoading(false); setRefreshing(false); }
  }, []);

  useEffect(() => { load(); }, [load]);

  const filteredHotels = useMemo(() => hotels.filter(h =>
    [h.hotel_name,h.email,h.city,h.state,h.country].some(v => String(v || "").toLowerCase().includes(search.toLowerCase()))
  ), [hotels, search]);

  const saveSetting = async (key, value) => {
    setSaving(true); setError(""); setNotice("");
    try { await apiRequest("/api/admin/settings",{method:"PUT",body:{setting_key:key,setting_value:value}}); setNotice("Platform setting saved."); await load(true); }
    catch(e){setError(e.message);}
    finally{setSaving(false);}
  };

  const saveContent = async (publish) => {
    setSaving(true); setError(""); setNotice("");
    try {
      let next = {...content};
      if (next.features_json) next.features = JSON.parse(next.features_json);
      if (next.faqs_json) next.faqs = JSON.parse(next.faqs_json);
      delete next.features_json; delete next.faqs_json;
      await apiRequest("/api/admin/content",{method:"PUT",body:{page_slug:"home",content:next,is_published:publish}});
      setContentPublished(publish);
      setNotice(publish ? "Homepage changes published." : "Homepage draft saved.");
      await load(true);
    } catch(e) { setError(e instanceof SyntaxError ? "Features and FAQs must contain valid JSON arrays." : e.message); }
    finally { setSaving(false); }
  };

  const saveTemplate = async template => {
    setSaving(true); setError(""); setNotice("");
    try { await apiRequest("/api/admin/email-templates",{method:"PUT",body:template}); setNotice("Email template saved."); await load(true); }
    catch(e){setError(e.message);}
    finally{setSaving(false);}
  };

  const createAnnouncement = async () => {
    setSaving(true); setError(""); setNotice("");
    try { await apiRequest("/api/admin/announcements",{method:"POST",body:announcementForm}); setAnnouncementForm({title:"",message:"",audience:"all",status:"draft"}); setNotice("Announcement saved as draft."); await load(true); }
    catch(e){setError(e.message);}
    finally{setSaving(false);}
  };

  const changeHotel = async (hotel, status) => {
    const reason = window.prompt(`Reason for setting ${hotel.hotel_name} to ${status}:`);
    if (!reason?.trim()) return;
    setSaving(true);
    try { await apiRequest("/api/admin/hotels/control",{method:"POST",body:{hotel_id:hotel.id,account_status:status,reason}}); setNotice("Hotel access updated."); await load(true); }
    catch(e){setError(e.message);}
    finally{setSaving(false);}
  };

  const signOut = async () => { await supabase.auth.signOut(); navigate("/admin/login",{replace:true}); };
  const chooseTab = id => { setTab(id); setMobileOpen(false); setError(""); setNotice(""); };
  const title = NAV.flatMap(g=>g.items).find(x=>x[0]===tab)?.[1] || "Overview";

  return <div className={`hospiq-admin-shell ${collapsed?"sidebar-collapsed":""}`}>
    {mobileOpen && <button className="admin-mobile-scrim" aria-label="Close menu" onClick={()=>setMobileOpen(false)} />}
    <aside className={`admin-sidebar ${mobileOpen?"mobile-open":""}`}>
      <div className="admin-brand"><span className="admin-brand-mark">H</span>{!collapsed && <span className="admin-brand-text">HOSPIQ<small>SUPER ADMIN</small></span>}</div>
      <button className="sidebar-collapse" onClick={()=>setCollapsed(v=>!v)} title={collapsed?"Expand sidebar":"Collapse sidebar"}>{collapsed?<ChevronRight/>:<ChevronLeft/>}</button>
      <div className="admin-nav-scroll">{NAV.map(group=><div className="admin-nav-group" key={group.group}><small>{!collapsed && group.group}</small>{group.items.map(([id,label,Icon])=><button key={id} title={collapsed?label:undefined} className={tab===id?"active":""} onClick={()=>chooseTab(id)}><Icon size={18}/>{!collapsed&&<span>{label}</span>}</button>)}</div>)}</div>
      <div className="admin-sidebar-bottom"><span><ShieldCheck size={16}/>{!collapsed&&"Secure administrator session"}</span><button onClick={signOut}><LogOut size={17}/>{!collapsed&&"Sign out"}</button>{!collapsed&&<small>Developed by JOMA'S MEDIA</small>}</div>
    </aside>

    <main className="admin-main">
      <header className="admin-topbar"><button className="mobile-menu-button" onClick={()=>setMobileOpen(true)} aria-label="Open navigation"><Menu/></button><div><small>HOSPIQ PLATFORM CONTROL CENTRE</small><h1>{title}</h1></div><div className="admin-top-actions"><a href="/" target="_blank" rel="noreferrer"><ExternalLink size={16}/> View website</a><button onClick={()=>load(true)} disabled={refreshing}><RefreshCw size={16}/> {refreshing?"Refreshing":"Refresh"}</button></div></header>
      {error&&<div className="admin-alert error"><AlertTriangle size={17}/>{error}</div>}
      {notice&&<div className="admin-alert success"><CheckCircle2 size={17}/>{notice}</div>}
      {loading?<div className="admin-loading">Loading secure platform data…</div>:<>
        {tab==="overview"&&<Overview stats={stats} hotels={hotels} onNavigate={chooseTab}/>}
        {tab==="hotels"&&<HotelManagement hotels={filteredHotels} search={search} setSearch={setSearch} changeHotel={changeHotel} saving={saving}/>}
        {tab==="payments"&&<div className="admin-panel"><h2>Licence payments</h2><p>Open the existing secure payment review workflow.</p><button className="admin-primary" onClick={()=>navigate("/admin/payments")}>Open payment approvals <ChevronRight size={16}/></button></div>}
        {tab==="staff"&&<StaffOverview hotels={hotels}/>}
        {tab==="home"&&<HomeEditor content={content} setContent={setContent} published={contentPublished} save={saveContent} saving={saving}/>}
        {tab==="pages"&&<PagesEditor content={content} setContent={setContent} save={saveContent} saving={saving}/>}
        {tab==="faqs"&&<JsonEditor title="Frequently asked questions" description="Edit the questions and answers displayed on the public homepage." value={content.faqs_json || JSON.stringify(content.faqs || [],null,2)} onChange={v=>setContent(c=>({...c,faqs_json:v}))} onSave={()=>saveContent(contentPublished)} saving={saving}/>}
        {tab==="branding"&&<BrandEditor value={brandForm} setValue={setBrandForm} save={()=>saveSetting("branding",brandForm)} saving={saving}/>}
        {tab==="settings"&&<SettingsEditor registration={registrationEnabled} setRegistration={setRegistrationEnabled} platform={platformForm} setPlatform={setPlatformForm} licence={licenceForm} setLicence={setLicenceForm} support={supportForm} setSupport={setSupportForm} save={saveSetting} saving={saving}/>}
        {tab==="emails"&&<EmailEditor templates={templates} save={saveTemplate} saving={saving}/>}
        {tab==="announcements"&&<AnnouncementsEditor items={announcements} value={announcementForm} setValue={setAnnouncementForm} create={createAnnouncement} saving={saving}/>}
        {tab==="support"&&<SupportEditor value={supportForm} setValue={setSupportForm} save={()=>saveSetting("support",supportForm)} saving={saving}/>}
        {tab==="audit"&&<AuditTable logs={audit}/>}
      </>}
      <footer className="admin-footer"><span>HOSPIQ Super Administration</span><strong>Powered by JOMA'S MEDIA · Developed by JOMA'S MEDIA</strong></footer>
    </main>
  </div>;
}

function Panel({title,subtitle,children,actions}){return <section className="admin-panel"><div className="admin-panel-heading"><div><h2>{title}</h2>{subtitle&&<p>{subtitle}</p>}</div>{actions}</div>{children}</section>}
function Overview({stats,hotels,onNavigate}){const cards=[["Registered hotels",stats.total_hotels??0,Building2],["Active licences",stats.active_licences??0,ShieldCheck],["Owners & staff",stats.total_members??0,Users],["Restricted / suspended",stats.restricted_hotels??0,Activity],["Verified revenue",money(stats.verified_revenue_usd),CreditCard],["Pending payments",stats.pending_payments??0,ClipboardList]];return <><div className="admin-welcome"><div><h2>Good to see you.</h2><p>Monitor the health and activity of the entire HOSPIQ platform.</p></div><span><Activity size={16}/> Live platform data</span></div><div className="admin-stat-grid">{cards.map(([label,value,Icon])=><article key={label}><span><Icon/></span><small>{label}</small><strong>{value}</strong></article>)}</div><Panel title="Recently registered hotels" subtitle="Latest hotel workspaces on HOSPIQ."><HotelTable hotels={hotels.slice(0,6)}/></Panel><div className="admin-quick-grid">{[["Website editor","Manage homepage and public content","home",Globe],["Platform settings","Pricing, trial, registration and maintenance","settings",Settings],["Announcements","Publish messages to platform users","announcements",Megaphone],["Audit log","Review administrator activity","audit",ClipboardList]].map(([t,d,id,I])=><button key={id} onClick={()=>onNavigate(id)}><I/><b>{t}</b><small>{d}</small><ChevronRight/></button>)}</div></>}
function HotelManagement({hotels,search,setSearch,changeHotel,saving}){return <Panel title="Hotel workspaces" subtitle={`${hotels.length} matching workspaces`}><div className="admin-search"><Search size={18}/><input value={search} onChange={e=>setSearch(e.target.value)} placeholder="Search hotel, email or location…"/></div><HotelTable hotels={hotels} actions={(h)=><div className="hotel-actions">{h.account_status==="suspended"?<button className="admin-success-button" disabled={saving} onClick={()=>changeHotel(h,"active")}>Restore</button>:<button className="admin-danger-button" disabled={saving} onClick={()=>changeHotel(h,"suspended")}>Suspend</button>}{h.account_status!=="restricted"&&<button className="admin-neutral-button" disabled={saving} onClick={()=>changeHotel(h,"restricted")}>Restrict</button>}</div>}/></Panel>}
function HotelTable({hotels,actions}){return <div className="admin-table-wrap"><table className="admin-table"><thead><tr><th>HOTEL</th><th>LOCATION</th><th>LICENCE</th><th>PLATFORM ACCESS</th><th>REGISTERED</th>{actions&&<th>ACTIONS</th>}</tr></thead><tbody>{hotels.map(h=><tr key={h.id}><td><b>{h.hotel_name}</b><small>{h.email}</small></td><td>{[h.city,h.state,h.country].filter(Boolean).join(", ")||"—"}</td><td><span className="admin-chip">{h.license_status||"unknown"}</span></td><td><span className={`admin-chip ${h.account_status==="suspended"?"danger":h.account_status==="restricted"?"warning":"good"}`}>{h.account_status||"active"}</span></td><td>{h.created_at?new Date(h.created_at).toLocaleDateString():"—"}</td>{actions&&<td>{actions(h)}</td>}</tr>)}</tbody></table>{!hotels.length&&<div className="admin-empty">No hotel workspaces found.</div>}</div>}
function StaffOverview({hotels}){return <Panel title="People and workspace access" subtitle="Select a hotel to review its owner and staff in the hotel workspace."><p>Staff roles and invitations remain managed inside each hotel's Staff module. Platform-wide staff controls can be added here without bypassing hotel ownership rules.</p><div className="admin-hotel-cards">{hotels.map(h=><article key={h.id}><Building2/><div><b>{h.hotel_name}</b><small>{h.email}</small></div><span>{h.account_status||"active"}</span></article>)}</div></Panel>}
function Field({label,value,onChange,type="text",placeholder,help}){return <label className="admin-field"><span>{label}</span><input type={type} value={value??""} onChange={e=>onChange(type==="number"?Number(e.target.value):e.target.value)} placeholder={placeholder}/>{help&&<small>{help}</small>}</label>}
function HomeEditor({content,setContent,published,save,saving}){const fields=[["hero_eyebrow","Hero eyebrow"],["hero_title","Main headline"],["hero_description","Hero description"],["hero_note","Trial note"],["about_eyebrow","About label"],["about_title","About headline"],["about_description","About description"],["pricing_title","Pricing headline"],["pricing_description","Pricing description"],["footer_tagline","Footer tagline"],["footer_description","Footer description"],["hospitality_title","Hospitality section headline"],["hospitality_description","Hospitality section description"],["benefits_title","Benefits section headline"],["benefits_description","Benefits section description"],["quotes_title","Hospitality quotes headline"],["quotes_description","Hospitality quotes description"],["final_title","Final call-to-action headline"],["final_description","Final call-to-action description"]];return <Panel title="Homepage content editor" subtitle="Changes are stored as drafts until published."><div className="admin-publish-status"><span className={published?"published":"draft"}>{published?"Published version active":"Draft / not yet published"}</span><a href="/" target="_blank" rel="noreferrer">Preview public website <ExternalLink size={14}/></a></div><div className="admin-form-grid">{fields.map(([key,label])=><label className={`admin-field ${key.includes("description")||key.includes("title")? "wide":""}`} key={key}><span>{label}</span>{key.includes("description")||key.includes("title")?<textarea rows={key.includes("description")?4:2} value={content[key]??""} onChange={e=>setContent(c=>({...c,[key]:e.target.value}))}/>:<input value={content[key]??""} onChange={e=>setContent(c=>({...c,[key]:e.target.value}))}/>}</label>)}</div><div className="admin-actions"><button className="admin-neutral-button" disabled={saving} onClick={()=>save(false)}>Save draft</button><button className="admin-primary" disabled={saving} onClick={()=>save(true)}><Save size={16}/> Save & publish</button></div></Panel>}
function PagesEditor({content,setContent,save,saving}){return <><Panel title="Homepage feature cards" subtitle="Use a JSON array of objects with title and text fields."><JsonEditor value={content.features_json||JSON.stringify(content.features||[],null,2)} onChange={v=>setContent(c=>({...c,features_json:v}))} onSave={()=>save(true)} saving={saving}/></Panel><Panel title="Homepage hospitality benefits" subtitle="Edit the benefits list displayed on the website."><Field label="Benefits (one per line)" value={(content.benefits||[]).join("\n")} onChange={v=>setContent(c=>({...c,benefits:v.split("\n").filter(Boolean)}))}/><div className="admin-actions"><button className="admin-primary" onClick={()=>save(true)} disabled={saving}>Publish benefits</button></div></Panel></>}
function JsonEditor({title,description,value,onChange,onSave,saving}){return <div className="admin-json-editor">{title&&<h3>{title}</h3>}{description&&<p>{description}</p>}<textarea rows={12} spellCheck="false" value={value} onChange={e=>onChange(e.target.value)}/><button className="admin-primary" disabled={saving} onClick={onSave}><Save size={16}/> Save changes</button></div>}
function BrandEditor({value,setValue,save,saving}){return <Panel title="Branding and search appearance" subtitle="Manage public brand details and search metadata."><div className="admin-form-grid">{Object.keys(value).map(k=><Field key={k} label={k.replaceAll("_"," ")} value={value[k]} onChange={v=>setValue(x=>({...x,[k]:v}))} type={k.includes("color")?"text":"text"}/>)}</div><button className="admin-primary" onClick={save} disabled={saving}>Save branding</button></Panel>}
function SettingsEditor({registration,setRegistration,platform,setPlatform,licence,setLicence,support,setSupport,save,saving}){return <div className="admin-settings-grid"><Panel title="Registration controls" subtitle="Control new hotel workspace registrations."><label className="admin-toggle">Accept new hotel registrations<input type="checkbox" checked={registration} onChange={e=>setRegistration(e.target.checked)}/></label><button className="admin-primary" disabled={saving} onClick={()=>save("registration",{enabled:registration})}>Save registration settings</button></Panel><Panel title="Maintenance mode" subtitle="Display a maintenance notice and pause public access according to platform rules."><label className="admin-toggle">Enable maintenance mode<input type="checkbox" checked={platform.maintenance_mode} onChange={e=>setPlatform(p=>({...p,maintenance_mode:e.target.checked}))}/></label><label className="admin-field"><span>Visitor message</span><textarea rows={3} value={platform.maintenance_message} onChange={e=>setPlatform(p=>({...p,maintenance_message:e.target.value}))}/></label><button className="admin-primary" disabled={saving} onClick={()=>save("platform",platform)}>Save maintenance settings</button></Panel><Panel title="Licence pricing" subtitle="Stored licence configuration. The current checkout and verification flow still uses its existing USD 100 / 7-day values; do not change these values until the payment-service migration is applied."><div className="admin-config-warning"><AlertTriangle size={16}/> Saving here updates the stored configuration only. It does not yet change Flutterwave checkout amounts, payment verification rules, or existing hotel trial dates.</div><div className="admin-form-grid"><Field label="Currency" value={licence.currency} onChange={v=>setLicence(p=>({...p,currency:v.toUpperCase()}))}/><Field label="Activation amount" type="number" value={licence.amount} onChange={v=>setLicence(p=>({...p,amount:v}))}/><Field label="Trial duration (days)" type="number" value={licence.trial_days} onChange={v=>setLicence(p=>({...p,trial_days:v}))}/><Field label="Grace period (days)" type="number" value={licence.grace_days} onChange={v=>setLicence(p=>({...p,grace_days:v}))}/></div><button className="admin-primary" disabled={saving} onClick={()=>save("licensing",licence)}>Save licence settings</button></Panel><Panel title="Support contacts" subtitle="Public contact details shown to customers."><SupportFields value={support} setValue={setSupport}/><button className="admin-primary" disabled={saving} onClick={()=>save("support",support)}>Save support contacts</button></Panel></div>}
function SupportFields({value,setValue}){return <div className="admin-form-grid"><Field label="Support email" value={value.email} onChange={v=>setValue(x=>({...x,email:v}))}/><Field label="Phone number" value={value.phone} onChange={v=>setValue(x=>({...x,phone:v}))}/><Field label="WhatsApp number" value={value.whatsapp} onChange={v=>setValue(x=>({...x,whatsapp:v}))}/></div>}
function SupportEditor({value,setValue,save,saving}){return <Panel title="Customer support contacts" subtitle="These values are stored centrally for the platform."><SupportFields value={value} setValue={setValue}/><button className="admin-primary" disabled={saving} onClick={save}>Save support details</button></Panel>}
function EmailEditor({templates,save,saving}){const [creating,setCreating]=useState(false);const [draft,setDraft]=useState({template_key:"platform_notice",subject:"HOSPIQ platform update",html_body:"<h1>Hello {{name}}</h1><p>{{message}}</p>",text_body:"{{message}}",is_enabled:true});return <Panel title="Branded email templates" subtitle="Create and maintain reusable branded email templates. Existing automated mail delivery remains on its current verified templates until each event is explicitly connected to a stored template."><div className="admin-actions"><button className="admin-neutral-button" onClick={()=>setCreating(v=>!v)}> {creating?"Close":"Create template"} </button></div>{creating&&<div className="admin-template"><div className="admin-form-grid"><Field label="Template key (unique)" value={draft.template_key} onChange={v=>setDraft(x=>({...x,template_key:v}))}/><Field label="Email subject" value={draft.subject} onChange={v=>setDraft(x=>({...x,subject:v}))}/><label className="admin-field wide"><span>HTML body</span><textarea rows={8} value={draft.html_body} onChange={e=>setDraft(x=>({...x,html_body:e.target.value}))}/></label></div><button className="admin-primary" disabled={saving} onClick={async()=>{await save(draft);setCreating(false)}}>Save new template</button></div>}<div className="admin-template-list">{templates.map(t=><EmailTemplate key={t.id||t.template_key} template={t} save={save} saving={saving}/>)}</div>{!templates.length&&!creating&&<div className="admin-empty">No email templates have been created yet.</div>}</Panel>}
function EmailTemplate({template,save,saving}){const [item,setItem]=useState(template);useEffect(()=>setItem(template),[template]);return <details className="admin-template"><summary><b>{item.template_key}</b><span>{item.is_enabled?"Enabled":"Disabled"}</span><ChevronDown size={16}/></summary><div className="admin-form-grid"><Field label="Subject" value={item.subject} onChange={v=>setItem(x=>({...x,subject:v}))}/><label className="admin-field wide"><span>HTML body</span><textarea rows={8} value={item.html_body} onChange={e=>setItem(x=>({...x,html_body:e.target.value}))}/></label><label className="admin-toggle wide">Template enabled<input type="checkbox" checked={!!item.is_enabled} onChange={e=>setItem(x=>({...x,is_enabled:e.target.checked}))}/></label></div><button className="admin-primary" disabled={saving} onClick={()=>save(item)}>Save template</button></details>}
function AnnouncementsEditor({items,value,setValue,create,saving}){return <div className="admin-settings-grid"><Panel title="Create announcement" subtitle="Save a draft announcement for a selected audience."><div className="admin-form-grid"><Field label="Announcement title" value={value.title} onChange={v=>setValue(x=>({...x,title:v}))}/><label className="admin-field"><span>Audience</span><select value={value.audience} onChange={e=>setValue(x=>({...x,audience:e.target.value}))}>{["all","owners","managers","receptionists"].map(x=><option key={x}>{x}</option>)}</select></label><label className="admin-field wide"><span>Message</span><textarea rows={5} value={value.message} onChange={e=>setValue(x=>({...x,message:e.target.value}))}/></label></div><button className="admin-primary" disabled={saving||!value.title.trim()||!value.message.trim()} onClick={create}>Save announcement draft</button></Panel><Panel title="Existing announcements"><div className="admin-list">{items.map(x=><article key={x.id}><b>{x.title}</b><small>{x.audience} · {x.status} · {new Date(x.created_at).toLocaleDateString()}</small><p>{x.message}</p></article>)}</div>{!items.length&&<div className="admin-empty">No announcements yet.</div>}</Panel></div>}
function AuditTable({logs}){return <Panel title="Administrator audit log" subtitle="Recent privileged platform actions."><div className="admin-table-wrap"><table className="admin-table"><thead><tr><th>TIME</th><th>ACTION</th><th>TARGET</th><th>SUMMARY</th></tr></thead><tbody>{logs.map(x=><tr key={x.id}><td>{new Date(x.created_at).toLocaleString()}</td><td>{x.action}</td><td>{x.target_type||"—"} {x.target_id||""}</td><td>{x.summary}</td></tr>)}</tbody></table>{!logs.length&&<div className="admin-empty">No administrator activity recorded yet.</div>}</div></Panel>}
