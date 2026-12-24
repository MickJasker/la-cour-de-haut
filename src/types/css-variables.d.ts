import "react";

declare module "react" {
  // Lets `style` take CSS custom properties without a cast.
  interface CSSProperties {
    [variable: `--${string}`]: string | number | undefined;
  }
}
