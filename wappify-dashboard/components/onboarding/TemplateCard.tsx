import * as React from "react";
import { Card, CardContent } from "@/components/ui/card";
import { UseCaseTemplate } from "@/lib/templates";
import { CheckCircle2, ArrowRight } from "lucide-react";
import * as LucideIcons from "lucide-react";

interface TemplateCardProps {
  template: UseCaseTemplate;
  isSelected?: boolean;
  onClick?: () => void;
}

export function TemplateCard({ template, isSelected, onClick }: TemplateCardProps) {
  const iconMap = LucideIcons as unknown as Record<
    string,
    React.ComponentType<{ className?: string }>
  >;
  const Icon = iconMap[template.icon] || LucideIcons.LayoutTemplate;

  return (
    <Card
      onClick={onClick}
      className={`group cursor-pointer relative overflow-hidden rounded-2xl transition-all duration-200 hover:shadow-md border-2 ${
        isSelected
          ? "border-primary bg-primary/5"
          : "border-border bg-card hover:border-primary/40"
      }`}
    >
      {isSelected && (
        <div className="absolute top-4 right-4 text-primary">
          <CheckCircle2 className="h-5 w-5" />
        </div>
      )}

      <CardContent className="p-6">
        <div
          className={`inline-flex p-3 rounded-xl mb-4 transition-colors ${
            isSelected
              ? "bg-primary text-primary-foreground"
              : "bg-muted text-muted-foreground group-hover:bg-primary/10 group-hover:text-primary"
          }`}
        >
          <Icon className="h-5 w-5" />
        </div>

        <h3 className="font-display text-lg font-semibold mb-2 text-foreground group-hover:text-primary transition-colors">
          {template.name}
        </h3>

        <p className="text-sm text-muted-foreground mb-5 min-h-[40px]">
          {template.description}
        </p>

        <div className="space-y-2">
          <p className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
            Best suited for
          </p>
          <ul className="text-sm text-foreground/85 space-y-1.5">
            {template.exampleUseCases.map((useCase, i) => (
              <li key={i} className="flex items-center gap-2">
                <div className="h-1.5 w-1.5 rounded-full bg-primary/60" />
                {useCase}
              </li>
            ))}
          </ul>
        </div>

        <div className="mt-6 flex items-center text-sm font-semibold text-primary opacity-0 group-hover:opacity-100 transition-opacity">
          Preview Template <ArrowRight className="ml-1 h-4 w-4" />
        </div>
      </CardContent>
    </Card>
  );
}
