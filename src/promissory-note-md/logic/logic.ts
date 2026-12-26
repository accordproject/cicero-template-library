import { IPayment, IResult, ITemplateModel } from "./generated/org.accordproject.promissorynotemd@0.2.0";
import { IMonetaryAmount, CurrencyCode } from "./generated/org.accordproject.money@0.3.0";

type PromissoryNoteMdResponse = {
    result: IResult;
};

function compoundInterestMultiple(annualInterest: number, numberOfDays: number): number {
    return Math.pow(1.0 + annualInterest, numberOfDays / 365.0);
}

function monetary(doubleValue: number, currencyCode: CurrencyCode): IMonetaryAmount {
    return {
        $class: 'org.accordproject.money@0.3.0.MonetaryAmount',
        doubleValue,
        currencyCode,
    };
}

// @ts-ignore
class PromissoryNoteMdLogic extends TemplateLogic<ITemplateModel> {
    // @ts-ignore now is passed by the runtime
    async trigger(data: ITemplateModel, request: IPayment, _state: unknown, now: string): Promise<PromissoryNoteMdResponse> {
        if (data.interestRate < 0.0) {
            throw new Error('Interest rate must be non-negative');
        }
        if (data.amount.doubleValue < 0.0) {
            throw new Error('Amount must be non-negative');
        }
        if (request.amountPaid.currencyCode !== data.amount.currencyCode) {
            throw new Error('Payment currency must match the loan currency');
        }

        const outstanding = data.amount.doubleValue - request.amountPaid.doubleValue;
        if (outstanding < 0.0) {
            throw new Error('Amount paid exceeds outstanding balance');
        }

        // Fixed reference date: 17 May 2018 13:53:33 EST
        const referenceDate = new Date('2018-05-17T13:53:33-05:00');
        const contractDate = new Date(data.date);
        const diffMs = referenceDate.getTime() - contractDate.getTime();
        const numberOfDays = Math.floor(diffMs / (1000 * 60 * 60 * 24));

        if (numberOfDays < 0) {
            throw new Error('Number of days must be non-negative');
        }

        const compounded = outstanding * compoundInterestMultiple(data.interestRate, numberOfDays);

        return {
            result: {
                outstandingBalance: monetary(compounded, data.amount.currencyCode),
                $timestamp: now,
                $class: 'org.accordproject.promissorynotemd@0.2.0.Result'
            }
        };
    }
}

export default PromissoryNoteMdLogic;
