import { useTheme } from "@/contexts/ThemeContext";
import { cn } from "@/lib/utils";
import { Truck, Users, LayoutDashboard, Moon, Sun, ClipboardList, HandCoins, LogOut, KeyRound, Fuel, Boxes, FileBadge2, ChevronDown, ChevronRight, UserRound, Settings2, BadgeDollarSign, Menu, X, BriefcaseBusiness, WalletCards, ListTodo, BarChart3, ArrowLeftRight, Box } from "lucide-react";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { Link, useLocation } from "wouter";
import { type ReactNode, useEffect, useState } from "react";
import { useAuth } from "@/contexts/AuthContext";
import { getModuleLicense, hasModuleAccess, moduleStatusLabel, remainingModuleDays } from "@/lib/module-access";

interface NavItem {
  label: string;
  href: string;
  icon: ReactNode;
  matchPaths: string[];
}

const navGroups = [
  {
    label: "Operação",
    icon: <BriefcaseBusiness className="h-[18px] w-[18px]" />,
    items: [
      { label: "Romaneios", href: "/romaneios", icon: <ClipboardList className="h-4 w-4" />, matchPaths: ["/romaneios", "/manifestos"] },
      { label: "Acerto de Viagem", href: "/viagens", icon: <Truck className="h-4 w-4" />, matchPaths: ["/viagens"] },
      { label: "ICMS", href: "/icms", icon: <FileBadge2 className="h-4 w-4" />, matchPaths: ["/icms"] },
      { label: "Abastecimentos", href: "/abastecimentos", icon: <Fuel className="h-4 w-4" />, matchPaths: ["/abastecimentos"] },
      { label: "Rotas", href: "/pedagios", icon: <BadgeDollarSign className="h-4 w-4" />, matchPaths: ["/pedagios"] },
    ],
  },
  {
    label: "Frota",
    icon: <Truck className="h-[18px] w-[18px]" />,
    items: [
      { label: "Veículos", href: "/cadastros/veiculos", icon: <Truck className="h-4 w-4" />, matchPaths: ["/cadastros/veiculos"] },
      { label: "Pneus", href: "/pneus", icon: <Truck className="h-4 w-4" />, matchPaths: ["/pneus"] },
      { label: "Manutenção", href: "/manutencao", icon: <Settings2 className="h-4 w-4" />, matchPaths: ["/manutencao"] },
    ],
  },
  {
    label: "Gestão",
    icon: <WalletCards className="h-[18px] w-[18px]" />,
    items: [
      { label: "DRE Operacional", href: "/financeiro", icon: <WalletCards className="h-4 w-4" />, matchPaths: ["/financeiro"] },
      { label: "Holerite", href: "/holerite", icon: <HandCoins className="h-4 w-4" />, matchPaths: ["/holerite", "/fechamentos"] },
      { label: "Almoxarifado", href: "/estoque", icon: <Boxes className="h-4 w-4" />, matchPaths: ["/estoque"] },
      { label: "CIOT", href: "/ciot/gerar", icon: <FileBadge2 className="h-4 w-4" />, matchPaths: ["/ciot"] },
      { label: "BI Gerencial", href: "/bi", icon: <BarChart3 className="h-4 w-4" />, matchPaths: ["/bi"] },
    ],
  },
  {
    label: "Cadastros",
    icon: <Users className="h-[18px] w-[18px]" />,
    items: [
      { label: "Motoristas", href: "/cadastros/motoristas", icon: <Users className="h-4 w-4" />, matchPaths: ["/cadastros/motoristas"] },
      { label: "Chapas", href: "/cadastros/chapas", icon: <UserRound className="h-4 w-4" />, matchPaths: ["/cadastros/chapas"] },
      { label: "Clientes e produtos", href: "/cadastros/clientes", icon: <HandCoins className="h-4 w-4" />, matchPaths: ["/cadastros/clientes", "/cadastros/produtos"] },
      { label: "Localidades", href: "/cadastros/locais", icon: <BadgeDollarSign className="h-4 w-4" />, matchPaths: ["/cadastros/locais"] },
      { label: "Fornecedores", href: "/cadastros/fornecedores", icon: <BriefcaseBusiness className="h-4 w-4" />, matchPaths: ["/cadastros/fornecedores"] },
      { label: "Empresa", href: "/cadastros/empresa", icon: <BriefcaseBusiness className="h-4 w-4" />, matchPaths: ["/cadastros/empresa"] },
    ],
  },
] satisfies Array<{ label: string; icon: ReactNode; items: NavItem[] }>;


export default function Layout({ children }: { children: ReactNode }) {
  const [location] = useLocation();
  const { theme, toggleTheme } = useTheme();
  const { user, logout } = useAuth();
  const [openGroups, setOpenGroups] = useState<Record<string, boolean>>(() => Object.fromEntries(navGroups.map(group => [group.label, group.items.some(item => item.matchPaths.some(path => location.startsWith(path)))])));
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const isDark = theme === "dark";
  const transportEnabled = hasModuleAccess(user, "TRANSPORTES");
  const transportLicense = getModuleLicense(user, "TRANSPORTES");
  const remainingDays = remainingModuleDays(transportLicense);
  const configuredPermissions = user?.permissoes && Object.keys(user.permissoes).length > 0;
  const permissionFor = (href: string) => href.startsWith("/demandas") ? "demandas" : href.startsWith("/romaneios") ? "romaneios" : href.startsWith("/viagens") || href.startsWith("/pedagios") ? "viagens" : href.startsWith("/abastecimentos") ? "abastecimentos" : href.startsWith("/manutencao") || href.startsWith("/pneus") ? "frota" : href.startsWith("/financeiro") || href.startsWith("/fechamentos") || href.startsWith("/holerite") ? "financeiro" : href.startsWith("/ciot") || href.startsWith("/fiscal") || href.startsWith("/icms") ? "fiscal" : href.startsWith("/comercial") ? "comercial" : href.startsWith("/bi") ? "bi" : href.startsWith("/cadastros") || href.startsWith("/estoque") ? "cadastros" : href.startsWith("/portal-motorista") ? "portal_motorista" : href.startsWith("/alertas") ? "dashboard" : "dashboard";
  const canAccessItem = (item: NavItem) => user?.role === "ADMIN" || !configuredPermissions || user?.permissoes?.[permissionFor(item.href)] === true;
  const canAccessStandalone = (permission: string) => user?.role === "ADMIN" || !configuredPermissions || user?.permissoes?.[permission] === true;


  useEffect(() => {
    setMobileMenuOpen(false);
  }, [location]);
  const initials = user?.name?.trim().split(/\s+/).slice(0, 2).map(part => part[0]).join("").toUpperCase() || "U";

  const isActive = (item: NavItem) =>
    item.matchPaths.some((p) =>
      p === "/" ? location === "/" : location.startsWith(p)
    );

  return (
    <div className={cn("flex min-h-screen min-w-0 bg-background", isDark && "dark")}>
      {mobileMenuOpen && (
        <button
          type="button"
          className="fixed inset-0 z-30 bg-black/45 backdrop-blur-[1px] xl:hidden"
          aria-label="Fechar menu"
          onClick={() => setMobileMenuOpen(false)}
        />
      )}

      {/* Sidebar */}
      <aside
        className={cn(
          "surface-glass fixed left-3 top-3 z-40 flex h-[calc(100vh-1.5rem)] w-[236px] flex-col rounded-[2rem] border border-sidebar-border/90 bg-sidebar/95 shadow-[0_24px_60px_rgba(15,23,42,0.12)] transition-transform duration-200 xl:left-4 xl:top-4 xl:h-[calc(100vh-2rem)] xl:translate-x-0",
          mobileMenuOpen ? "translate-x-0" : "-translate-x-[120%]",
        )}
      >
        {/* Logo */}
        <div className="flex items-center gap-3 border-b border-sidebar-border/80 px-5 py-5">
          <div className="flex h-10 w-10 items-center justify-center rounded-2xl bg-gradient-to-br from-[#075181] to-[#1378a7] shadow-sm ring-1 ring-amber-400/35">
            <Truck className="h-5 w-5 text-primary-foreground" />
          </div>
          <span className="font-display text-[15px] font-bold leading-tight text-sidebar-foreground">
            Radasa System
          </span>
          <button
            type="button"
            className="ml-auto flex h-9 w-9 items-center justify-center rounded-xl text-muted-foreground hover:bg-sidebar-accent xl:hidden"
            aria-label="Fechar menu"
            onClick={() => setMobileMenuOpen(false)}
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Nav */}
        <nav className="min-h-0 flex-1 space-y-1.5 overflow-y-auto px-3 py-4">
          <Link
            href="~/modulos"
            onClick={() => setMobileMenuOpen(false)}
            className="mb-3 flex items-center gap-3 rounded-2xl border border-sidebar-border/80 bg-white/50 px-3 py-3 text-[12px] font-semibold text-sidebar-foreground shadow-sm transition hover:bg-sidebar-accent/60 dark:bg-white/5"
          >
            <ArrowLeftRight className="h-4 w-4 text-primary" />
            <span className="min-w-0 flex-1"><span className="block truncate">Transportes</span><span className="block text-[10px] font-normal text-muted-foreground">Trocar módulo</span></span>
          </Link>

          {transportEnabled && canAccessStandalone("dashboard") && <Link
            href="/teste"
            onClick={() => setMobileMenuOpen(false)}
            data-active={location === "/teste" ? "true" : undefined}
            className={cn(
              "radasa-nav-item flex items-center gap-3 rounded-2xl px-3 py-3 text-[13px] font-medium transition-all",
              location === "/teste" ? "bg-sidebar-accent font-semibold text-sidebar-accent-foreground" : "text-muted-foreground hover:bg-sidebar-accent/50 hover:text-sidebar-foreground",
            )}
          >
            <Box className={cn("h-[18px] w-[18px]", location === "/teste" && "text-primary")} />
            Dashboard 3D
            {location === "/teste" && <span className="ml-auto h-1.5 w-1.5 rounded-full bg-primary" />}
          </Link>}

          {transportEnabled && canAccessStandalone("demandas") && <Link
            href="/demandas"
            onClick={() => setMobileMenuOpen(false)}
            data-active={location.startsWith("/demandas") ? "true" : undefined}
            className={cn(
              "radasa-nav-item flex items-center gap-3 rounded-2xl px-3 py-3 text-[13px] font-medium transition-all",
              location.startsWith("/demandas") ? "bg-sidebar-accent font-semibold text-sidebar-accent-foreground" : "text-muted-foreground hover:bg-sidebar-accent/50 hover:text-sidebar-foreground",
            )}
          >
            <ListTodo className={cn("h-[18px] w-[18px]", location.startsWith("/demandas") && "text-primary")} />
            Demandas
            {location.startsWith("/demandas") && <span className="ml-auto h-1.5 w-1.5 rounded-full bg-primary" />}
          </Link>}

          {transportEnabled && canAccessStandalone("dashboard") && <Link
            href="/"
            onClick={() => setMobileMenuOpen(false)}
            data-active={location === "/" ? "true" : undefined}
            className={cn(
              "radasa-nav-item flex items-center gap-3 rounded-2xl px-3 py-3 text-[13px] font-medium transition-all",
              location === "/" ? "bg-sidebar-accent font-semibold text-sidebar-accent-foreground" : "text-muted-foreground hover:bg-sidebar-accent/50 hover:text-sidebar-foreground",
            )}
          >
            <LayoutDashboard className={cn("h-[18px] w-[18px]", location === "/" && "text-primary")} />
            Visão Geral
            {location === "/" && <span className="ml-auto h-1.5 w-1.5 rounded-full bg-primary" />}
          </Link>}

          {transportEnabled && navGroups.map(group => ({ ...group, items: group.items.filter(canAccessItem) })).filter(group => group.items.length > 0).map(group => {
            const groupActive = group.items.some(isActive);
            const open = openGroups[group.label] ?? false;
            return (
              <div key={group.label} className="space-y-1">
                <button
                  type="button"
                  onClick={() => setOpenGroups(current => ({ ...current, [group.label]: !open }))}
                  data-active={groupActive ? "true" : undefined}
                  aria-expanded={open}
                  className={cn(
                    "radasa-nav-item flex w-full items-center gap-3 rounded-2xl px-3 py-3 text-[13px] font-medium transition-all",
                    groupActive ? "bg-sidebar-accent text-sidebar-accent-foreground font-semibold" : "text-muted-foreground hover:bg-sidebar-accent/50 hover:text-sidebar-foreground",
                  )}
                >
                  <span className={cn(groupActive && "text-primary")}>{group.icon}</span>
                  {group.label}
                  {open ? <ChevronDown className="ml-auto h-4 w-4" /> : <ChevronRight className="ml-auto h-4 w-4" />}
                </button>
                {open && (
                  <div className="ml-4 space-y-1 border-l border-sidebar-border/80 pl-3">
                    {group.items.map(item => {
                      const active = isActive(item);
                      return (
                        <Link key={item.href} href={item.href} onClick={() => setMobileMenuOpen(false)} data-active={active ? "true" : undefined} className={cn(
                          "radasa-nav-item flex items-center gap-2 rounded-xl px-3 py-2.5 text-[12px] font-medium transition-colors",
                          active ? "bg-sidebar-accent text-sidebar-accent-foreground" : "text-muted-foreground hover:bg-sidebar-accent/50 hover:text-sidebar-foreground",
                        )}>
                          {item.icon}{item.label}
                        </Link>
                      );
                    })}
                  </div>
                )}
              </div>
            );
          })}
        </nav>

        {/* User profile */}
        <div className="border-t border-sidebar-border/80 px-4 py-4 bg-sidebar/60">
          <div className="mb-3 rounded-2xl border border-sidebar-border bg-sidebar-accent/30 px-3 py-2.5" aria-label="Situação da licença Transportes">
            <div className="text-[10px] font-semibold uppercase tracking-wide text-muted-foreground">Licença Transportes</div>
            <div className="mt-0.5 truncate text-[11px] font-semibold text-sidebar-foreground" title={transportLicense?.expiresAt ? `Vencimento: ${new Date(transportLicense.expiresAt).toLocaleDateString("pt-BR")}` : undefined}>
              {user?.role === "ADMIN" ? "Sem vencimento" : moduleStatusLabel(transportLicense)}
            </div>
            {transportEnabled && remainingDays !== null && remainingDays <= 7 && (
              <div className="mt-1 text-[10px] font-medium text-amber-600 dark:text-amber-400">Licença próxima do vencimento</div>
            )}
          </div>
          <div className="flex items-center gap-3">
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <button type="button" className="flex h-10 w-10 shrink-0 items-center justify-center overflow-hidden rounded-2xl bg-gradient-to-br from-primary to-chart-2 text-xs font-bold text-primary-foreground shadow-sm transition hover:ring-4 hover:ring-primary/15" aria-label="Abrir opções do perfil">{user?.fotoPerfil ? <img src={user.fotoPerfil} alt="Foto de perfil" className="h-full w-full object-cover" /> : initials}</button>
              </DropdownMenuTrigger>
              <DropdownMenuContent side="top" align="start" className="w-48">
                <DropdownMenuItem asChild><Link href="~/modulos" className="flex cursor-pointer items-center gap-2"><ArrowLeftRight className="h-4 w-4"/>Trocar módulo</Link></DropdownMenuItem>
                <DropdownMenuItem asChild><Link href="~/perfil" className="flex cursor-pointer items-center gap-2"><UserRound className="h-4 w-4"/>Meu perfil</Link></DropdownMenuItem>
                <DropdownMenuItem asChild><Link href="~/alterar-senha" className="flex cursor-pointer items-center gap-2"><KeyRound className="h-4 w-4"/>Alterar senha</Link></DropdownMenuItem>
                
              </DropdownMenuContent>
            </DropdownMenu>
            <div className="min-w-0 flex-1">
              <p className="truncate text-[13px] font-semibold text-sidebar-foreground">
                {user?.name}
              </p>
              <p className="truncate text-[11px] text-muted-foreground">
                @{user?.username}
              </p>
            </div>
            <button
              type="button"
              onClick={logout}
              className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl text-muted-foreground transition hover:bg-destructive/10 hover:text-destructive"
              aria-label="Sair da conta"
              title="Sair da conta"
            >
              <LogOut className="h-4 w-4" />
            </button>
          </div>
        </div>
      </aside>

      {/* Main content */}
      <div className="flex min-h-screen min-w-0 flex-1 flex-col xl:ml-[268px]">
        <header className="surface-glass sticky top-0 z-20 mx-3 mt-3 flex h-14 items-center gap-3 rounded-2xl border border-border/70 bg-background/85 px-3 shadow-sm backdrop-blur sm:mx-4 sm:px-4 xl:hidden">
          <button
            type="button"
            onClick={() => setMobileMenuOpen(true)}
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border bg-card text-foreground shadow-sm"
            aria-label="Abrir menu"
          >
            <Menu className="h-5 w-5" />
          </button>
          <div className="flex min-w-0 items-center gap-2">
            <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-primary to-chart-2">
              <Truck className="h-4 w-4 text-primary-foreground" />
            </div>
            <span className="truncate font-display text-sm font-bold">Radasa System</span>
          </div>
        </header>

        <main data-radasa-main className="min-h-0 min-w-0 flex-1 overflow-x-hidden p-3 sm:p-4 md:p-6 lg:p-7 xl:p-8">
          <div className="radasa-page-enter w-full min-w-0 max-w-full">{children}</div>
        </main>

        {/* Footer with theme toggle */}
        <footer className="mx-3 mb-3 mt-2 flex items-center justify-end border-t border-border/40 px-3 py-3 sm:mx-4 sm:px-4 md:mx-6 md:px-6 xl:mx-8 xl:px-8">
          <button
            onClick={toggleTheme}
            className="surface-glass flex items-center gap-2 rounded-full border border-border/70 bg-card/85 px-3.5 py-2 text-xs font-medium text-muted-foreground shadow-sm transition-all duration-200 hover:bg-accent hover:text-accent-foreground hover:border-primary/30 active:scale-95"
            aria-label="Alternar tema"
            title={isDark ? "Mudar para modo claro" : "Mudar para modo escuro"}
          >
            {isDark ? (
              <>
                <Sun className="h-3.5 w-3.5 text-amber-500" />
                <span>Modo claro</span>
              </>
            ) : (
              <>
                <Moon className="h-3.5 w-3.5 text-slate-500" />
                <span>Modo escuro</span>
              </>
            )}
          </button>
        </footer>
      </div>
    </div>
  );
}
