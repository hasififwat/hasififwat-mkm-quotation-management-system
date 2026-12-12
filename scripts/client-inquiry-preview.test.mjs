import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { runInNewContext } from "node:vm";
import ts from "typescript";

const clientSources = new Map([
  ["./InquiryComparison", "src/features/clients/InquiryComparison.tsx"],
  ["./ClientExpandedQuotations", "src/features/clients/ClientExpandedQuotations.tsx"],
  ["./ClientsListingPage", "src/features/clients/ClientsListingPage.tsx"],
  ["~/components/ui/list-controls", "src/components/ui/list-controls.tsx"],
].map(([id, filename]) => {
  const { outputText } = ts.transpileModule(readFileSync(filename, "utf8"), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.ReactJSX },
  });
  return [id, { filename, outputText }];
}));

function loadClientViews(entry, data, hooks = {}, globals = {}) {
  const noop = () => null;
  const jsx = (type, props) => ({ type, props });
  const Fragment = Symbol("Fragment");
  const modules = {
    react: {
      Fragment,
      useEffect: noop,
      useMemo: create => create(),
      useState: value => [value, noop],
      useRef: current => ({ current }),
      ...hooks,
    },
    "react/jsx-runtime": { jsx, jsxs: jsx, Fragment },
    "convex/react": {
      useQuery() {
        if (data instanceof Error) throw data;
        return data;
      },
      useQueries: () => ({ clientInquiries: data }),
    },
    "convex/_generated/api": { api: { inquiries: { forClient: "forClient" } } },
    "convex/constants": { PAGE_SIZE: 25 },
    "next/link": { default: "a" },
    "next/navigation": { useRouter: () => ({}), useSearchParams: () => new URLSearchParams() },
    "~/components/ui/button": { Button: "button" },
    "~/components/ui/badge": { Badge: "badge" },
    "~/components/ui/separator": { Separator: "separator" },
    "~/components/ui/skeleton": { Skeleton: "skeleton" },
    "~/components/ui/table": {
      Table: "table", TableBody: "tbody", TableCell: "td", TableHead: "th", TableHeader: "thead", TableRow: "tr",
    },
    "~/features/quotation/revision-display": { revisionDate: value => value },
    "~/lib/utils": { cn: (...parts) => parts.filter(Boolean).join(" ") },
    "~/features/quotation/inquiry-display": {
      inquiryStatusLabel: { active: "Active", closed: "Closed", accepted: "Accepted" },
      inquiryClosureLabel: { manual: "Inquiry closed without acceptance" },
    },
  };
  function load(id) {
    if (modules[id]) return modules[id];
    if (!clientSources.has(id)) return new Proxy({}, { get: () => noop });

    const { filename, outputText } = clientSources.get(id);
    const exports = {};
    runInNewContext(outputText, { exports, Error, ...globals, require: load }, { filename });
    modules[id] = exports;
    return exports;
  }

  return load(entry);
}

function loadInquiryViews(data, hooks, globals) {
  return loadClientViews("./InquiryComparison", data, hooks, globals);
}

function elements(element) {
  if (Array.isArray(element)) return Array.from(element).flatMap(elements);
  if (!element || typeof element !== "object") return [];
  const rendered = typeof element.type === "function" ? element.type(element.props) : null;
  return rendered ? elements(rendered) : [element, ...elements(element.props?.children)];
}

function textContent(element) {
  if (Array.isArray(element)) return element.map(textContent).join("");
  if (typeof element === "string" || typeof element === "number") return String(element);
  if (!element) return "";
  return textContent(typeof element.type === "function" ? element.type(element.props) : element.props?.children);
}

function isQuotationDivider(node) {
  return node.type === "separator" && node.props.orientation !== "vertical";
}

function previewElements(data, children) {
  const views = loadInquiryViews(data);
  return elements(views.ClientInquiryPreview({ clientId: "client-1", children }));
}

function renderPreview(data) {
  return previewElements(data).filter(node => node.props?.href?.startsWith("/quotations/")
    && node.props?.["aria-label"]).map(node => node.props.href);
}

function inquiry(id, outcome, status) {
  return {
    id, outcome, deadline: 1000, opened_at: "2026-11-24T02:48:00Z",
    options: [{ family_id: id, revision_id: id, reference: id, status, reason: "manual", total_amount: 100 }],
  };
}

test("the directory shows the last closed Inquiry by outcome time, even if it opened earlier", () => {
  const mostRecentlyOpened = inquiry("later-opening", { type: "manual", at: 100 }, "closed");
  const mostRecentlyClosed = inquiry("later-closure", { type: "accepted", at: 300 }, "accepted");
  const links = renderPreview({ inquiries: [mostRecentlyOpened, mostRecentlyClosed], actions_enabled: true, server_now: 400 });
  assert.deepEqual(links, ["/quotations/review/later-closure"]);
});

test("an open Inquiry takes precedence over closed history and exposes its active quotation edit", () => {
  const open = inquiry("ongoing", null, "active");
  const closed = inquiry("closed", { type: "manual", at: 100 }, "closed");
  const links = renderPreview({ inquiries: [closed, open], actions_enabled: true, server_now: 400 });
  assert.deepEqual(links, ["/quotations/review/ongoing", "/quotations/edit/ongoing"]);
});

test("the directory stacks Inquiry options with a divider and links each reference to review", () => {
  const open = inquiry("ongoing", null, "active");
  open.options[0].departure_date = "2026-09-03";
  open.options[0].return_date = "2026-09-17";
  open.options.push(...inquiry("closed-option", null, "closed").options);
  const nodes = previewElements({ inquiries: [open], actions_enabled: true, server_now: 400 });

  assert.ok(nodes.every(node => node.props?.href !== "/clients/client-1"));
  assert.deepEqual(nodes.filter(node => isQuotationDivider(node)
    || ["ongoing", "closed-option"].includes(node.props?.children)).map(node => node.props.href ?? node.type), [
    "/quotations/review/ongoing", "separator", "/quotations/review/closed-option",
  ]);
  assert.ok(nodes.some(node => node.type === "p" && textContent(node) === "03 SEP 2026 – 17 SEP 2026"));
  assert.ok(nodes.some(node => node.props?.children === "Dates not recorded"));
  assert.ok(nodes.some(node => node.props?.children === "Inquiry closed without acceptance"));
  assert.deepEqual(nodes.filter(node => node.props?.href?.startsWith("/quotations/edit/")).map(node => node.props.href), [
    "/quotations/edit/ongoing",
  ]);
  const readOnly = previewElements({ inquiries: [open], actions_enabled: false, server_now: 400 });
  assert.ok(readOnly.every(node => !node.props?.href?.startsWith("/quotations/edit/")));
});

const unavailableInquiries = new Error("Could not find public function for 'inquiries:forClient'");
const emptyQuotationsMessage = "No current quotations for this client.";

test("the directory keeps standalone quotations below its error when Inquiries fail", () => {
  const standalone = { type: "a", props: { href: "/quotations/review/standalone", children: "Q-100" } };
  const nodes = previewElements(unavailableInquiries, standalone);

  assert.equal(nodes.find(node => node.props?.role === "alert")?.props.children, "Unable to load Inquiries.");
  assert.deepEqual(nodes.filter(node => node.props?.role === "alert" || node.type === "separator" || node.props?.href)
    .map(node => node.props.href ?? node.props.role ?? node.type), ["alert", "separator", "/quotations/review/standalone"]);
});

test("the directory shows the no-current-quotations state only after a successful empty result", () => {
  const nodesOnError = previewElements(unavailableInquiries);
  const nodesWhileLoading = previewElements(undefined);
  const nodesWhenEmpty = previewElements({ inquiries: [], actions_enabled: true, server_now: 400 });
  const showsEmptyQuotations = nodes => nodes.some(node => node.props?.children === emptyQuotationsMessage);

  assert.equal(nodesOnError.find(node => node.props?.role === "alert")?.props.children, "Unable to load Inquiries.");
  assert.equal(showsEmptyQuotations(nodesOnError), false);
  assert.equal(nodesWhileLoading.find(node => node.props?.role === "status")?.props.children, "Loading Inquiries…");
  const loadingGrid = nodesWhileLoading.find(node => node.props?.["aria-hidden"] === "true");
  assert.equal(loadingGrid.props.children.length, 5);
  assert.ok(loadingGrid.props.children.every(column => elements(column).some(node => node.type === "skeleton")));
  assert.equal(showsEmptyQuotations(nodesWhileLoading), false);
  assert.equal(showsEmptyQuotations(nodesWhenEmpty), true);
  assert.ok(nodesWhenEmpty.some(node => node.props?.href === "/quotations/create?client_id=client-1"));
});

function renderClientListing(inquiries = []) {
  const state = [];
  let nextState = 0;
  const views = loadClientViews("./ClientsListingPage", { inquiries, actions_enabled: true, server_now: 400 }, {
    useState(initialValue) {
      const index = nextState++;
      if (!(index in state)) state[index] = initialValue;
      return [state[index], value => { state[index] = value; }];
    },
  });
  const client = {
    id: "client-1", name: "Fixture Client", phone_number: "0123456789", created_at: "2026-12-01", last_quotation_at: "2026-12-02",
    quotation_count: 2 + inquiries.length,
    quotations: [
      ...["first", "second"].map((id, index) => ({
        id, quotation_number: `1448H-000${index + 1}`, status: "sent", total_amount: 100, package_name: `Package ${id}`,
        pic_name: "Fixture PIC", branch: "Fixture Branch", created_at: "2026-12-01", updated_at: "2026-12-02",
      })),
      ...inquiries.flatMap(inquiry => inquiry.options.map(option => ({
        id: option.revision_id, inquiry_id: inquiry.id, quotation_number: option.reference,
        created_at: "2026-11-24", updated_at: "2026-11-25",
      }))),
    ],
  };

  return () => {
    nextState = 0;
    return elements(views.default({
      clients: [client], isDone: true, isFirstPage: true, continueCursor: null,
      searchTerm: "", picFilters: [], allPics: [], offset: 0, total: 1, loadStatus: "loaded",
    }));
  };
}

test("the Clients listing offers history and a prefilled quote beneath the name while the quotation row is collapsed", () => {
  const nodes = renderClientListing()();
  const nameCell = nodes.find(node => node.type === "th" && node.props.scope === "row");
  const nameAndLink = elements(nameCell).filter(node => node.props?.children === "Fixture Client" || node.props?.href);

  assert.deepEqual(nameAndLink.map(node => node.props.children), ["Fixture Client", "View client and history", "Create quote"]);
  assert.equal(nameAndLink[2].props.href, "/quotations/create?client_id=client-1");
  assert.equal(nameAndLink[2].props["aria-label"], "Create quote for Fixture Client");
  assert.equal(nameAndLink[1].props.href, "/clients/client-1");
  assert.equal(nodes.find(node => node.props?.["aria-label"] === "Expand quotations for Fixture Client").props["aria-expanded"], false);
  assert.ok(nodes.every(node => node.props?.["aria-label"] !== "Client quotations"));
});

test("the Clients listing keeps all six columns and client metadata in their dedicated cells", () => {
  const nodes = renderClientListing()();
  const header = nodes.find(node => node.type === "thead");
  assert.deepEqual(elements(header).filter(node => node.type === "th").map(textContent), [
    "", "Name", "Phone", "Quotations", "Last Quotation", "Client Since",
  ]);
  const body = nodes.find(node => node.type === "tbody");
  const cells = elements(body).filter(node => node.type === "th" || node.type === "td");
  assert.equal(cells.length, 6);
  assert.equal(elements(cells[1]).find(node => node.props?.href).props["aria-label"], "View client and history for Fixture Client");
  assert.equal(cells[3].props["aria-label"], "2 current quotations");
  assert.deepEqual(cells.slice(2).map(cell => Array.from(cell.props.children, textContent)), [
    ["Phone", "0123456789"], ["Quotations", "2"], ["Last quotation", "02/12/2026"], ["Client since", "01/12/2026"],
  ]);
  assert.deepEqual([cells[4], cells[5]].map(cell => elements(cell).find(node => node.type === "time").props.dateTime), [
    "2026-12-02", "2026-12-01",
  ]);
});

test("the expanded Clients row stacks standalone quotations with Preview and Edit and no copy gesture", () => {
  const render = renderClientListing();
  const toggle = render().find(node => node.props?.["aria-label"] === "Expand quotations for Fixture Client");
  toggle.props.onClick();
  const expanded = render();
  const collapse = expanded.find(node => node.props?.["aria-label"] === "Collapse quotations for Fixture Client");
  const detail = expanded.find(node => node.type === "tr" && node.props.id === collapse.props["aria-controls"]);
  const nodes = elements(detail);

  assert.equal(collapse.props["aria-expanded"], true);
  assert.equal(detail.props.children.props.colSpan, 6);
  assert.ok(nodes.every(node => !node.props?.onPointerDown && !node.props?.onContextMenu));
  assert.ok(nodes.every(node => node.props?.children !== "Hold down on a row to copy its details to clipboard."));
  assert.ok(nodes.every(node => node.props?.href !== "/clients/client-1"));
  assert.deepEqual(nodes.filter(node => isQuotationDivider(node)
    || node.props?.["aria-label"]?.match(/^(Preview|Edit) quotation /)).map(node => node.props.href ?? node.type), [
    "/quotations/review/first", "/quotations/edit/first", "separator", "/quotations/review/second", "/quotations/edit/second",
  ]);
  assert.ok(nodes.some(node => node.props?.children === "Fixture Branch"));

  collapse.props.onClick();
  assert.ok(render().every(node => node.props?.id !== detail.props.id));
});

test("Inquiry and standalone quotations share one surface with a divider between them", () => {
  const render = renderClientListing([inquiry("ongoing", null, "active")]);
  render().find(node => node.props?.["aria-label"] === "Expand quotations for Fixture Client").props.onClick();
  const regions = render().filter(node => node.props?.["aria-label"] === "Client quotations");
  assert.equal(regions.length, 1);
  const nodes = elements(regions[0]);
  assert.deepEqual(nodes.filter(node => isQuotationDivider(node)
    || node.props?.["aria-label"]?.startsWith("Preview quotation ")).map(node => node.props.href ?? node.type), [
    "/quotations/review/ongoing", "separator", "/quotations/review/first", "separator", "/quotations/review/second",
  ]);
});

function quotationSections(nodes, id) {
  const row = nodes.find(node => node.type === "div" && Array.isArray(node.props?.children)
    && node.props.children.length === 5
    && elements(node.props.children[0]).some(child => child.props?.href === `/quotations/review/${id}`));
  assert.ok(row, `Quotation ${id} has five distinct columns`);
  return Array.from(row.props.children);
}

test("expanded standalone quotations separate quotation, PIC, record info, status, and amount", () => {
  const render = renderClientListing();
  render().find(node => node.props?.["aria-label"] === "Expand quotations for Fixture Client").props.onClick();
  const sections = quotationSections(render(), "first");

  assert.deepEqual(sections.map(section => textContent(section.props.children[0])), [
    "Quotation", "PIC & Branch", "Record Info", "Status", "Amount",
  ]);
  assert.equal(textContent(sections[0]), "QuotationPackage first1448H-0001PreviewEdit");
  assert.equal(textContent(sections[1]), "PIC & BranchFixture PICFixture Branch");
  assert.equal(textContent(sections[2]), "Record InfoCreated: 01/12/2026Updated: 02/12/2026Year: 1448H");
  assert.equal(textContent(sections[3]), "StatusSent");
  assert.equal(textContent(sections[4]), "AmountRM 100.00");
});

test("expanded Inquiry options receive record dates by revision ID and separate status from amount", () => {
  const open = inquiry("ongoing", null, "active");
  open.options[0].reference = "1448H-0323-R2";
  const render = renderClientListing([open]);
  render().find(node => node.props?.["aria-label"] === "Expand quotations for Fixture Client").props.onClick();
  const sections = quotationSections(render(), "ongoing");

  assert.deepEqual(sections.map(section => textContent(section.props.children[0])), [
    "Quotation", "Umrah Dates", "Record Info", "Status", "Amount",
  ]);
  assert.equal(textContent(sections[2]), "Record InfoCreated: 24/11/2026Updated: 25/11/2026Year: 1448H");
  assert.equal(textContent(sections[3]), "StatusActive");
  assert.equal(textContent(sections[4]), "AmountRM 100.00");
});

test("Inquiry record info shows a placeholder when dates and a standard quotation reference are absent", () => {
  const nodes = previewElements({ inquiries: [inquiry("nonstandard", null, "active")], actions_enabled: true, server_now: 400 });
  assert.equal(textContent(quotationSections(nodes, "nonstandard")[2]), "Record Info—");
});

test("the client detail timeline shows an inline error when Inquiries fail", () => {
  const views = loadInquiryViews(unavailableInquiries);
  const nodes = elements(views.default({ clientId: "client-1" }));

  assert.equal(nodes.find(node => node.props?.role === "alert")?.props.children, "Unable to load Inquiries.");
});

function renderTimeline() {
  const open = inquiry("ongoing", null, "active");
  const closed = inquiry("closed", { type: "manual", at: Date.parse("2026-11-25T07:30:00Z") }, "closed");
  const accepted = inquiry("accepted", { type: "accepted", at: 200, revision_id: "accepted" }, "accepted");
  const data = { inquiries: [open, closed, accepted], actions_enabled: true, server_now: 400 };
  const state = new Map();
  let nextState = 0;
  let onResize;
  const effects = [];
  const views = loadInquiryViews(data, {
    useState(initialValue) {
      const index = nextState++;
      if (!state.has(index)) state.set(index, initialValue);
      return [state.get(index), value => state.set(index, value)];
    },
    useEffect(effect) { effects.push(effect); },
  }, {
    window: { location: { hash: "" }, addEventListener() {} },
    ResizeObserver: class {
      constructor(callback) { onResize = callback; }
      observe() {}
    },
  });

  function render() {
    nextState = 0;
    effects.length = 0;
    return views.default({ clientId: "client-1" });
  }

  const initial = render();
  initial.props.ref.current = {};
  effects.splice(0).forEach(effect => effect());

  return {
    render,
    disclosure(id) {
      return elements(render()).find(node => node.type === "button" && node.props["aria-describedby"] === `inquiry-${id}-summary`);
    },
    previewLinks(withinInquiry) {
      const nodes = elements(render());
      const scope = withinInquiry ? elements(nodes.find(node => node.props?.id === `inquiry-${withinInquiry}`)) : nodes;
      return scope.filter(node => node.props?.["aria-label"]?.startsWith("Preview quotation"))
        .map(node => node.props.href);
    },
    editLinks() {
      return elements(render()).filter(node => node.props?.href?.startsWith("/quotations/edit/"))
        .map(node => node.props.href);
    },
    resize(width) { onResize([{ contentRect: { width } }]); },
  };
}

test("narrow client detail reveals only the selected Inquiry inline and can collapse it", () => {
  const timeline = renderTimeline();
  timeline.resize(390);
  assert.equal(timeline.disclosure("ongoing").props["aria-expanded"], false);
  assert.deepEqual(timeline.previewLinks(), []);

  timeline.disclosure("ongoing").props.onClick();
  assert.equal(timeline.disclosure("ongoing").props["aria-expanded"], true);
  assert.deepEqual(timeline.previewLinks("ongoing"), ["/quotations/review/ongoing"]);
  assert.deepEqual(timeline.editLinks(), ["/quotations/edit/ongoing"]);

  timeline.disclosure("ongoing").props.onClick();
  assert.deepEqual(timeline.previewLinks(), []);
});

test("wide client detail shows one quotation pane and preserves selection when narrowed", () => {
  const timeline = renderTimeline();
  timeline.resize(1000);
  assert.equal(timeline.disclosure("ongoing").props["aria-pressed"], true);
  assert.deepEqual(timeline.previewLinks(), ["/quotations/review/ongoing"]);
  assert.deepEqual(timeline.previewLinks("ongoing"), []);

  timeline.disclosure("accepted").props.onClick();
  assert.equal(timeline.disclosure("accepted").props["aria-pressed"], true);
  assert.deepEqual(timeline.previewLinks(), ["/quotations/review/accepted"]);
  assert.deepEqual(timeline.editLinks(), []);

  timeline.resize(390);
  assert.equal(timeline.disclosure("accepted").props["aria-expanded"], true);
  assert.deepEqual(timeline.previewLinks("accepted"), ["/quotations/review/accepted"]);
});

test("timeline summaries show closure time for closed Inquiries and prices only in quotation details", () => {
  const timeline = renderTimeline();
  timeline.resize(1000);
  const nodes = elements(timeline.render());
  const summaries = ["ongoing", "closed", "accepted"].map(id =>
    elements(nodes.find(node => node.props?.id === `inquiry-${id}-summary`)),
  );

  assert.deepEqual(
    summaries.map(summary => summary.find(node => node.type === "time")?.props.dateTime),
    [undefined, "2026-11-25T07:30:00.000Z", undefined],
  );
  const showsPrice = node => typeof node.props?.children === "string" && /RM\s*100/.test(node.props.children);
  assert.ok(summaries.every(summary => !summary.some(showsPrice)));
  const quotations = nodes.find(node => node.type === "ul" && node.props["aria-label"] === "Quotations");
  assert.ok(elements(quotations).some(showsPrice));
});
