import type {
  PartnerOrganization,
  PartnerOrgMember,
  PartnerOrgRole,
  PartnerOrgType,
  PartnerProjectLink,
  Project,
  SupplyPackageLink,
} from "@/types";
import { requireStaffPermission, requireStaffSession } from "../shared/authShared";
import {
  readJsonStorage,
  simulateLatency,
  STORAGE_KEYS,
  writeJsonStorage,
} from "../shared/localStore";
import { ensureManagementSeeded } from "./seedData";

function daysAgo(days: number): string {
  return new Date(Date.now() - days * 86400 * 1000).toISOString();
}

const DEFAULT_ORGS: PartnerOrganization[] = [
  {
    id: "org-trd-001",
    name: "Prayag Solar Components Pvt. Ltd.",
    type: "trader",
    gstNumber: "09AAACP4821F1Z5",
    status: "active",
    createdAt: daysAgo(50),
  },
  {
    id: "org-trd-002",
    name: "Awadh Energy & Batteries LLP",
    type: "trader",
    gstNumber: "09AABCA9014K1Z2",
    status: "active",
    createdAt: daysAgo(40),
  },
  {
    id: "org-vnd-001",
    name: "Sangam Grid Engineers",
    type: "vendor",
    gstNumber: "09AABCS2270M1Z8",
    status: "active",
    createdAt: daysAgo(46),
  },
  {
    id: "org-vnd-002",
    name: "Kashi Galvanized Poles & Infra",
    type: "vendor",
    gstNumber: "09AADCK5508H1Z1",
    status: "active",
    createdAt: daysAgo(32),
  },
];

const DEFAULT_MEMBERS: PartnerOrgMember[] = [
  {
    id: "om-001",
    organizationId: "org-trd-001",
    fullName: "Arvind Shukla",
    email: "arvind@prayagsolar.in",
    phone: "9839001122",
    orgRole: "owner",
    status: "active",
    createdAt: daysAgo(48),
  },
  {
    id: "om-002",
    organizationId: "org-trd-001",
    fullName: "Neha Srivastava",
    email: "neha@prayagsolar.in",
    phone: "9415003344",
    orgRole: "manager",
    status: "active",
    createdAt: daysAgo(35),
  },
  {
    id: "om-003",
    organizationId: "org-vnd-001",
    fullName: "Rajeev Pandey",
    email: "rajeev@sangamgrid.in",
    phone: "9919005566",
    orgRole: "owner",
    status: "active",
    createdAt: daysAgo(44),
  },
  {
    id: "om-004",
    organizationId: "org-vnd-002",
    fullName: "Manoj Gupta",
    email: "manoj@kashipoles.in",
    phone: "9794007788",
    orgRole: "manager",
    status: "active",
    createdAt: daysAgo(29),
  },
];

const DEFAULT_LINKS: PartnerProjectLink[] = [
  {
    id: "ppl-001",
    projectId: "proj-up-east",
    organizationId: "org-trd-001",
    role: "trader",
    assignedAt: daysAgo(42),
  },
  {
    id: "ppl-002",
    projectId: "proj-up-east",
    organizationId: "org-vnd-001",
    role: "vendor",
    assignedAt: daysAgo(42),
  },
  {
    id: "ppl-003",
    projectId: "proj-awadh-cent",
    organizationId: "org-trd-002",
    role: "trader",
    assignedAt: daysAgo(30),
  },
  {
    id: "ppl-004",
    projectId: "proj-awadh-cent",
    organizationId: "org-vnd-002",
    role: "vendor",
    assignedAt: daysAgo(30),
  },
];

const DEFAULT_PACKAGES: SupplyPackageLink[] = [
  {
    id: "sp-001",
    projectId: "proj-up-east",
    traderOrgId: "org-trd-001",
    vendorOrgId: "org-vnd-001",
    status: "active",
    createdAt: daysAgo(40),
  },
  {
    id: "sp-002",
    projectId: "proj-awadh-cent",
    traderOrgId: "org-trd-002",
    vendorOrgId: "org-vnd-002",
    status: "active",
    createdAt: daysAgo(28),
  },
];

function loadOrgs(): PartnerOrganization[] {
  const existing = readJsonStorage<PartnerOrganization[] | null>(
    STORAGE_KEYS.PARTNER_ORGS,
    null
  );
  if (existing && existing.length > 0) return existing;
  writeJsonStorage(STORAGE_KEYS.PARTNER_ORGS, DEFAULT_ORGS);
  return DEFAULT_ORGS;
}

function loadMembers(): PartnerOrgMember[] {
  const existing = readJsonStorage<PartnerOrgMember[] | null>(
    STORAGE_KEYS.PARTNER_ORG_MEMBERS,
    null
  );
  if (existing && existing.length > 0) return existing;
  writeJsonStorage(STORAGE_KEYS.PARTNER_ORG_MEMBERS, DEFAULT_MEMBERS);
  return DEFAULT_MEMBERS;
}

function loadLinks(): PartnerProjectLink[] {
  const existing = readJsonStorage<PartnerProjectLink[] | null>(
    STORAGE_KEYS.PARTNER_PROJECT_LINKS,
    null
  );
  if (existing && existing.length > 0) return existing;
  writeJsonStorage(STORAGE_KEYS.PARTNER_PROJECT_LINKS, DEFAULT_LINKS);
  return DEFAULT_LINKS;
}

function loadPackages(): SupplyPackageLink[] {
  const existing = readJsonStorage<SupplyPackageLink[] | null>(
    STORAGE_KEYS.SUPPLY_PACKAGE_LINKS,
    null
  );
  if (existing && existing.length > 0) return existing;
  writeJsonStorage(STORAGE_KEYS.SUPPLY_PACKAGE_LINKS, DEFAULT_PACKAGES);
  return DEFAULT_PACKAGES;
}

export const partnerOrgService = {
  async loadAll(): Promise<{
    organizations: PartnerOrganization[];
    members: PartnerOrgMember[];
    links: PartnerProjectLink[];
    supplyPackages: SupplyPackageLink[];
    projects: Project[];
  }> {
    await simulateLatency(160, 280);
    requireStaffSession();
    ensureManagementSeeded();
    return {
      organizations: loadOrgs(),
      members: loadMembers(),
      links: loadLinks(),
      supplyPackages: loadPackages(),
      projects: readJsonStorage<Project[]>(STORAGE_KEYS.PROJECTS, []),
    };
  },

  async createOrg(input: {
    name: string;
    type: PartnerOrgType;
    gstNumber?: string;
  }): Promise<PartnerOrganization> {
    await simulateLatency(180, 300);
    requireStaffPermission("partners:write");
    const orgs = loadOrgs();
    const org: PartnerOrganization = {
      id: `org-${input.type === "trader" ? "trd" : "vnd"}-${Date.now().toString(36)}`,
      name: input.name.trim(),
      type: input.type,
      gstNumber: input.gstNumber?.trim().toUpperCase() || undefined,
      status: "active",
      createdAt: new Date().toISOString(),
    };
    writeJsonStorage(STORAGE_KEYS.PARTNER_ORGS, [org, ...orgs]);
    return org;
  },

  async addMember(input: {
    organizationId: string;
    fullName: string;
    email: string;
    phone?: string;
    password: string;
    orgRole: PartnerOrgRole;
  }): Promise<PartnerOrgMember> {
    await simulateLatency(180, 300);
    requireStaffPermission("partners:write");
    const members = loadMembers();
    const email = input.email.trim().toLowerCase();
    if (members.some((m) => m.email.toLowerCase() === email)) {
      throw new Error("A member with this email already exists.");
    }
    const member: PartnerOrgMember = {
      id: `om-${Date.now().toString(36)}`,
      organizationId: input.organizationId,
      fullName: input.fullName.trim(),
      email,
      phone: input.phone?.trim() || undefined,
      orgRole: input.orgRole,
      status: "active",
      createdAt: new Date().toISOString(),
    };
    writeJsonStorage(STORAGE_KEYS.PARTNER_ORG_MEMBERS, [...members, member]);
    return member;
  },

  async syncOrgProjects(
    org: PartnerOrganization,
    projectIds: string[]
  ): Promise<PartnerProjectLink[]> {
    await simulateLatency(160, 280);
    requireStaffPermission("partners:write");
    const links = loadLinks().filter((l) => l.organizationId !== org.id);
    const now = new Date().toISOString();
    const added: PartnerProjectLink[] = projectIds.map((pid) => ({
      id: `ppl-${org.id}-${pid}`,
      projectId: pid,
      organizationId: org.id,
      role: org.type,
      assignedAt: now,
    }));
    const next = [...links, ...added];
    writeJsonStorage(STORAGE_KEYS.PARTNER_PROJECT_LINKS, next);
    return next;
  },

  async removeOrgFromProject(
    orgId: string,
    projectId: string
  ): Promise<PartnerProjectLink[]> {
    await simulateLatency(140, 240);
    requireStaffPermission("partners:write");
    const next = loadLinks().filter(
      (l) => !(l.organizationId === orgId && l.projectId === projectId)
    );
    writeJsonStorage(STORAGE_KEYS.PARTNER_PROJECT_LINKS, next);
    return next;
  },

  async linkSupplyPackage(input: {
    projectId: string;
    traderOrgId: string;
    vendorOrgId: string;
  }): Promise<{
    supplyPackages: SupplyPackageLink[];
    links: PartnerProjectLink[];
  }> {
    await simulateLatency(180, 300);
    requireStaffPermission("partners:write");
    const packages = loadPackages();
    const dup = packages.some(
      (sp) =>
        sp.projectId === input.projectId &&
        sp.traderOrgId === input.traderOrgId &&
        sp.vendorOrgId === input.vendorOrgId
    );
    if (dup) {
      throw new Error("This Trader ↔ Vendor supply package is already linked on that project.");
    }

    const now = new Date().toISOString();
    const newPkg: SupplyPackageLink = {
      id: `sp-${Date.now().toString(36)}`,
      projectId: input.projectId,
      traderOrgId: input.traderOrgId,
      vendorOrgId: input.vendorOrgId,
      status: "active",
      createdAt: now,
    };
    const nextPackages = [newPkg, ...packages];
    writeJsonStorage(STORAGE_KEYS.SUPPLY_PACKAGE_LINKS, nextPackages);

    // Ensure both partners are assigned to the project automatically (matches solar-light-project)
    let nextLinks = loadLinks();
    if (
      !nextLinks.some(
        (l) => l.projectId === input.projectId && l.organizationId === input.traderOrgId
      )
    ) {
      nextLinks = [
        ...nextLinks,
        {
          id: `ppl-${input.traderOrgId}-${input.projectId}`,
          projectId: input.projectId,
          organizationId: input.traderOrgId,
          role: "trader",
          assignedAt: now,
        },
      ];
    }
    if (
      !nextLinks.some(
        (l) => l.projectId === input.projectId && l.organizationId === input.vendorOrgId
      )
    ) {
      nextLinks = [
        ...nextLinks,
        {
          id: `ppl-${input.vendorOrgId}-${input.projectId}`,
          projectId: input.projectId,
          organizationId: input.vendorOrgId,
          role: "vendor",
          assignedAt: now,
        },
      ];
    }
    writeJsonStorage(STORAGE_KEYS.PARTNER_PROJECT_LINKS, nextLinks);

    return { supplyPackages: nextPackages, links: nextLinks };
  },

  async removeSupplyPackage(id: string): Promise<SupplyPackageLink[]> {
    await simulateLatency(140, 220);
    requireStaffPermission("partners:write");
    const next = loadPackages().filter((sp) => sp.id !== id);
    writeJsonStorage(STORAGE_KEYS.SUPPLY_PACKAGE_LINKS, next);
    return next;
  },
};
