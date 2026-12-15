import { cva, type VariantProps } from 'class-variance-authority'
import { type LucideIcon, X } from 'lucide-react'
import { Dialog } from 'radix-ui'
import React from 'react'

import { type ButtonProps, buttonVariants } from './button'
import { cn } from './cn'
import { IconeHalo } from './pastilleIcone'

const popupVariants = cva(
  `fixed z-100 top-[50%] left-[50%] translate-x-[-50%] translate-y-[-50%] bg-primary-foreground border border-border
  rounded-md shadow-xl transition ease-in-out flex flex-col max-h-[85vh]`,
  {
    variants: {
      size: {
        default:
          'min-w-[400px] confort:w-[calc(100%-2rem)] confort:max-w-md confort:min-w-0 confort:rounded-xl',
        lg: 'min-w-[50%]',
        xl: 'min-w-[80%]',
      },
    },
    defaultVariants: {
      size: 'default',
    },
  },
)

interface PopupTriggerProps
  extends React.ComponentPropsWithoutRef<typeof Dialog.Trigger>,
    ButtonProps {}

interface PopupContentProps
  extends React.ComponentPropsWithoutRef<typeof Dialog.Content>,
    VariantProps<typeof popupVariants> {}

const Popup = ({
  modal = false,
  ...props
}: React.ComponentPropsWithoutRef<typeof Dialog.Root>) => (
  <Dialog.Root modal={modal} {...props} />
)
Popup.displayName = 'Popup'

const PopupClose = Dialog.Close
const PopupPortal = Dialog.Portal

const PopupContent = React.forwardRef<
  React.ComponentRef<typeof Dialog.Content>,
  PopupContentProps
>(({ className, size, children, ...props }, ref) => (
  <PopupPortal>
    <PopupOverlay />
    <PopupDescription />
    <Dialog.Content
      ref={ref}
      className={cn(popupVariants({ size }), className)}
      {...props}
    >
      {children}
      <PopupClose className="absolute right-4 top-4 rounded-full text-foreground bg-foreground/0 p-1 cursor-pointer ring-offset-background transition duration-300 hover:bg-primary/20 hover:text-primary focus:outline-none disabled:pointer-events-none data-[state=open]:bg-secondary">
        <X className="h-5 w-5" />
        <span className="sr-only">Close</span>
      </PopupClose>
    </Dialog.Content>
  </PopupPortal>
))
PopupContent.displayName = Dialog.Content.displayName

const PopupOverlay = React.forwardRef<
  React.ComponentRef<typeof Dialog.Overlay>,
  React.ComponentPropsWithoutRef<typeof Dialog.Overlay>
>(({ className, ...props }, ref) => (
  <Dialog.Overlay
    className={cn(
      'fixed inset-0 z-50 cursor-pointer bg-background/1 backdrop-blur-xs data-[state=open]:animate-in data-[state=closed]:animate-out data-[state=closed]:fade-out-0 data-[state=open]:fade-in-0',
      className,
    )}
    {...props}
    ref={ref}
  />
))
PopupOverlay.displayName = Dialog.Overlay.displayName

const PopupTrigger = React.forwardRef<
  React.ComponentRef<typeof Dialog.Trigger>,
  PopupTriggerProps
>(({ className, variant, size, asChild, ...props }, ref) => (
  <Dialog.Trigger
    ref={ref}
    asChild={asChild}
    className={
      asChild ? className : cn(buttonVariants({ variant, size, className }))
    }
    {...props}
  />
))
PopupTrigger.displayName = Dialog.Trigger.displayName

const PopupHeader = React.forwardRef<
  HTMLDivElement,
  React.HTMLAttributes<HTMLDivElement>
>(({ className, ...props }, ref) => (
  <div
    ref={ref}
    className={cn('px-6 py-6 border-b border-border', className)}
    {...props}
  />
))
PopupHeader.displayName = 'PopupHeader'

const PopupTitle = React.forwardRef<
  React.ComponentRef<typeof Dialog.Title>,
  React.ComponentPropsWithoutRef<typeof Dialog.Title> & { icon?: LucideIcon }
>(({ className, children, icon: Icon, ...props }, ref) => (
  <Dialog.Title
    ref={ref}
    className={cn(
      'flex gap-5 items-center text-lg font-semibold m-0',
      className,
    )}
    {...props}
  >
    <IconeHalo icone={Icon} />
    {children}
  </Dialog.Title>
))
PopupTitle.displayName = 'PopupTitle'

const PopupDescription = React.forwardRef<
  React.ComponentRef<typeof Dialog.Description>,
  React.ComponentPropsWithoutRef<typeof Dialog.Title>
>(({ className, ...props }, ref) => (
  <Dialog.Description
    ref={ref}
    className={cn('text-sm text-gray-600', className)}
    {...props}
  />
))
PopupDescription.displayName = 'PopupDescription'

const PopupBody = React.forwardRef<
  HTMLDivElement,
  React.HTMLAttributes<HTMLDivElement>
>(({ className, ...props }, ref) => (
  <div
    ref={ref}
    className={cn('overflow-y-auto flex-1 min-h-0 px-6 py-6', className)}
    {...props}
  />
))
PopupBody.displayName = 'PopupBody'

const PopupFooter = React.forwardRef<
  HTMLDivElement,
  React.HTMLAttributes<HTMLDivElement>
>(({ className, ...props }, ref) => (
  <div
    ref={ref}
    className={cn(
      // Actions groupées à droite, action principale en dernier : l'ordre du
      // DOM suit l'ordre visuel, donc aussi l'ordre de tabulation.
      'flex justify-end gap-2 px-6 py-4 border-t border-border',
      className,
    )}
    {...props}
  />
))
PopupFooter.displayName = 'PopupFooter'

export {
  Popup,
  PopupBody,
  PopupContent,
  PopupDescription,
  PopupFooter,
  PopupHeader,
  PopupTitle,
  PopupTrigger,
}
