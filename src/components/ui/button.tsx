import { Button as ButtonPrimitive } from "@base-ui/react/button";
import { cva, type VariantProps } from "class-variance-authority";
import { cn } from "cn";

const buttonVariants = cva(
  "group/button inline-flex shrink-0 items-center justify-center rounded-[6px] border border-transparent bg-clip-padding text-sm font-medium whitespace-nowrap transition-[background-color,color,border-color,box-shadow,opacity] outline-none select-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/35 duration-(--motion-fast) ease-snap disabled:pointer-events-none disabled:opacity-50 aria-invalid:border-destructive aria-invalid:ring-3 aria-invalid:ring-destructive/20 dark:aria-invalid:border-destructive/50 dark:aria-invalid:ring-destructive/40 [&_svg]:pointer-events-none [&_svg]:shrink-0 [&_svg:not([class*='size-'])]:size-4",
  {
    variants: {
      variant: {
        default:
          "bg-primary text-primary-foreground shadow-[inset_0_0.5px_0_rgb(255_255_255/0.22),0_0.5px_1px_rgb(0_0_0/0.12)] hover:bg-primary/92",
        outline:
          "border-input bg-background text-foreground shadow-[0_0.5px_1px_rgb(0_0_0/0.06),inset_0_0.5px_0_rgb(255_255_255/0.85)] hover:bg-sidebar aria-expanded:bg-muted aria-expanded:text-foreground dark:shadow-[0_0.5px_1px_rgb(0_0_0/0.5),inset_0_0.5px_0_rgb(255_255_255/0.07)] dark:hover:bg-muted",
        secondary:
          "bg-muted text-foreground hover:bg-sidebar-accent aria-expanded:bg-sidebar-accent aria-expanded:text-foreground",
        ghost:
          "text-muted-foreground hover:bg-muted hover:text-foreground aria-expanded:bg-muted aria-expanded:text-foreground",
        destructive:
          "bg-destructive text-white shadow-[inset_0_0.5px_0_rgb(255_255_255/0.22),0_0.5px_1px_rgb(0_0_0/0.12)] hover:bg-destructive/90 focus-visible:border-destructive/40 focus-visible:ring-destructive/25 dark:text-black",
        link: "text-primary underline-offset-4 hover:underline",
      },
      /* Phones keep their touch sizes; from `md` up controls take macOS
         proportions. */
      size: {
        default:
          "h-9 gap-1.5 px-3 text-[0.8125rem] md:h-7.5 has-data-[icon=inline-end]:pr-2.5 has-data-[icon=inline-start]:pl-2.5",
        xs: "h-7 gap-1 px-2 text-xs md:h-6 in-data-[slot=button-group]:rounded-[5px] has-data-[icon=inline-end]:pr-1.5 has-data-[icon=inline-start]:pl-1.5 [&_svg:not([class*='size-'])]:size-3",
        sm: "h-8 gap-1.5 px-2.5 text-xs md:h-7 in-data-[slot=button-group]:rounded-[5px] has-data-[icon=inline-end]:pr-1.5 has-data-[icon=inline-start]:pl-1.5 [&_svg:not([class*='size-'])]:size-3.5",
        lg: "h-11 gap-1.5 px-3.5 text-sm md:h-8.5 has-data-[icon=inline-end]:pr-3 has-data-[icon=inline-start]:pl-3",
        icon: "size-9 md:size-7",
        "icon-xs":
          "size-7 md:size-6 in-data-[slot=button-group]:rounded-[5px] [&_svg:not([class*='size-'])]:size-3",
        "icon-sm": "size-8 md:size-7 in-data-[slot=button-group]:rounded-[5px]",
        "icon-lg": "size-11 md:size-8",
      },
    },
    defaultVariants: {
      variant: "default",
      size: "default",
    },
  },
);

function Button({
  className,
  variant = "default",
  size = "default",
  ...props
}: ButtonPrimitive.Props & VariantProps<typeof buttonVariants>) {
  return (
    <ButtonPrimitive
      data-slot="button"
      className={cn(buttonVariants({ variant, size, className }))}
      {...props}
    />
  );
}

export { Button, buttonVariants };
