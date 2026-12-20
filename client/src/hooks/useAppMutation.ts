import { useMutation, type UseMutationOptions } from '@tanstack/react-query';
import { useToast } from '../components/ui/Toast';
import { getApiErrorMessage } from '../lib/apiError';
import { UISound } from '../lib/animatedUi';

type AppMutationOptions<TData, TError, TVariables, TContext> = UseMutationOptions<
  TData,
  TError,
  TVariables,
  TContext
> & {
  successMessage?: string | ((data: TData, variables: TVariables) => string);
  errorMessage?: string | ((error: TError, variables: TVariables) => string);
  showSuccessToast?: boolean;
  showErrorToast?: boolean;
};

export function useAppMutation<
  TData = unknown,
  TError = unknown,
  TVariables = void,
  TContext = unknown,
>(options: AppMutationOptions<TData, TError, TVariables, TContext>) {
  const toast = useToast();
  const {
    successMessage,
    errorMessage,
    showSuccessToast = true,
    showErrorToast = true,
    onSuccess,
    onError,
    ...rest
  } = options;

  return useMutation<TData, TError, TVariables, TContext>({
    ...rest,
    onSuccess: (data, variables, context, mutation) => {
      if (showSuccessToast) {
        const msg =
          typeof successMessage === 'function'
            ? successMessage(data, variables)
            : successMessage ?? 'Action completed successfully!';
        toast.success(msg);
        if (/\b(delet|remov|revok)/i.test(msg)) UISound.remove();
        else UISound.save();
      } else {
        UISound.save();
      }
      onSuccess?.(data, variables, context, mutation);
    },
    onError: (error, variables, context, mutation) => {
      if (showErrorToast) {
        const msg =
          typeof errorMessage === 'function'
            ? errorMessage(error, variables)
            : errorMessage ?? getApiErrorMessage(error);
        toast.error(msg);
      } else {
        UISound.error();
      }
      onError?.(error, variables, context, mutation);
    },
  });
}
