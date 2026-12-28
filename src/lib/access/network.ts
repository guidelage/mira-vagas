import { networkInterfaces } from "node:os";
import { readPassword } from "./password.ts";

/** Placas de máquina virtual e de VPN têm endereço, mas o celular não chega nelas. */
const VIRTUAL = /vethernet|wsl|docker|virtualbox|vmware|hyper-v|loopback|tailscale|zerotier|^(br-|veth|utun|tun|tap)/i;

/** Endereços deste computador na rede local, o mais provável primeiro. */
export function lanAddresses(interfaces = networkInterfaces()): string[] {
  return Object.entries(interfaces)
    .filter(([name]) => !VIRTUAL.test(name))
    .flatMap(([, addresses = []]) => addresses)
    .filter(({ family, internal, address }) => family === "IPv4" && !internal && !address.startsWith("169.254."))
    .map(({ address }) => address)
    .sort((a, b) => Number(b.startsWith("192.168.")) - Number(a.startsWith("192.168.")));
}

export interface ServerPlan {
  host: "127.0.0.1" | "0.0.0.0";
  /** Endereços para abrir no celular. Vazio = só este computador. */
  addresses: string[];
  problem: string | null;
}

/**
 * A rede só abre com uma senha que valha, e só em `npm start`. No modo dev, o Next atende
 * ferramentas próprias (abrir arquivo no editor, ler o código) antes de o proxy pedir a senha.
 */
export function planServer(mode: "dev" | "start", env: Record<string, string | undefined> = process.env, addresses = lanAddresses): ServerPlan {
  const { password, problem } = readPassword(env.MIRA_SENHA ?? "");
  return password && mode === "start" ? { host: "0.0.0.0", addresses: addresses(), problem } : { host: "127.0.0.1", addresses: [], problem };
}
