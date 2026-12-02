import {
  Body,
  Button,
  Container,
  Head,
  Heading,
  Html,
  Link,
  Preview,
  Section,
  Text,
} from "@react-email/components";
import type { ReactNode } from "react";
import { brand } from "@/lib/config/brand";
import { cs } from "@/lib/i18n/cs";

/** Společná kostra transakčních e-mailů zákaznického účtu. Bez obrázků, pixelů a trackingu. */
export function CustomerEmailLayout({
  preview,
  heading,
  children,
}: {
  preview: string;
  heading: string;
  children: ReactNode;
}) {
  return (
    <Html lang="cs">
      <Head />
      <Preview>{preview}</Preview>
      <Body style={{ backgroundColor: brand.colors.accent, fontFamily: "Arial, sans-serif" }}>
        <Container style={{ maxWidth: 520, margin: "24px auto", padding: 24, background: "#fff" }}>
          <Text style={{ color: "#666", fontSize: 13, margin: 0 }}>{brand.name}</Text>
          <Heading as="h1" style={{ fontSize: 22 }}>
            {heading}
          </Heading>
          {children}
        </Container>
      </Body>
    </Html>
  );
}

export function CustomerEmailButton({ href, children }: { href: string; children: ReactNode }) {
  return (
    <Section style={{ margin: "24px 0" }}>
      <Button
        href={href}
        style={{
          backgroundColor: brand.colors.primary,
          color: brand.colors.primaryForeground,
          padding: "12px 20px",
          borderRadius: 9999,
          fontWeight: 700,
        }}
      >
        {children}
      </Button>
    </Section>
  );
}

export function CustomerEmailFallback({ href }: { href: string }) {
  return (
    <Text style={{ fontSize: 13, color: "#666" }}>
      {cs.email.fallback} <Link href={href}>{href}</Link>
    </Text>
  );
}

export function CustomerEmailNote({ children }: { children: ReactNode }) {
  return <Text style={{ fontSize: 13, color: "#666" }}>{children}</Text>;
}
