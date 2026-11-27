import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  input,
} from '@angular/core';
import { DomSanitizer, SafeHtml } from '@angular/platform-browser';
import { icons } from 'lucide';

type IconNodeChild = [string, Record<string, string | number>];
type LucideTupleDef = [string, Record<string, unknown>, IconNodeChild[]];

function toPascalCase(kebab: string): string {
  return kebab
    .split(/[-_\s]+/)
    .filter(Boolean)
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join('');
}

@Component({
  selector: 'app-icon',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <svg
      [attr.width]="size()"
      [attr.height]="size()"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      [attr.stroke-width]="strokeWidth()"
      stroke-linecap="round"
      stroke-linejoin="round"
      aria-hidden="true"
      class="fp-lucide-icon"
      [innerHTML]="svgBody()"
    ></svg>
  `,
  styles: [
    `
      :host {
        display: inline-flex;
        align-items: center;
        justify-content: center;
        line-height: 0;
        flex-shrink: 0;
      }
    `,
  ],
})
export class IconComponent {
  private readonly sanitizer = inject(DomSanitizer);

  readonly name = input.required<string>();
  readonly size = input<number>(17);
  readonly strokeWidth = input<number>(1.85);

  readonly svgBody = computed<SafeHtml>(() => {
    const key = toPascalCase(this.name()) as keyof typeof icons;
    const rawDef = (icons[key] ?? icons['Circle']) as unknown;
    if (!Array.isArray(rawDef)) {
      return this.sanitizer.bypassSecurityTrustHtml('');
    }

    const children: IconNodeChild[] =
      rawDef[0] === 'svg' && Array.isArray((rawDef as LucideTupleDef)[2])
        ? (rawDef as LucideTupleDef)[2]
        : (rawDef as IconNodeChild[]).filter((item) => Array.isArray(item));

    const inner = children
      .map(([tag, attrs]) => {
        const attrText = Object.entries(attrs ?? {})
          .map(([k, v]) => `${k}="${String(v)}"`)
          .join(' ');
        return `<${tag} ${attrText}></${tag}>`;
      })
      .join('');
    return this.sanitizer.bypassSecurityTrustHtml(inner);
  });
}
