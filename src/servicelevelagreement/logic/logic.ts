import {
    ITemplateModel,
    IMonthSummary,
    IInvoiceCredit,
    IServiceCreditPaymentEvent
} from "./generated/org.accordproject.servicelevelagreement@0.2.0";

const NS = 'org.accordproject.servicelevelagreement@0.2.0';

type SLAResponse = {
    result: IInvoiceCredit;
    events: IServiceCreditPaymentEvent[];
};

/**
 * Safety: round to 2 decimal places and clamp to >= 0
 */
function toFixed(credit: number): number {
    return Math.max(0.0, Math.round(credit * 100.0) / 100.0);
}

// @ts-ignore TemplateLogic is imported by the runtime
class ServiceLevelAgreementLogic extends TemplateLogic<ITemplateModel> {
    // @ts-ignore now is passed by the runtime
    async trigger(data: ITemplateModel, request: IMonthSummary, _state: unknown, now: string): Promise<SLAResponse> {
        // Pre-conditions
        if (
            data.availability1 < 0.0 ||
            data.serviceCredit1 < 0.0 ||
            data.availability2 < 0.0 ||
            data.serviceCredit2 < 0.0
        ) {
            throw new Error('Template variables must not be negative.');
        }
        if (request.monthlyServiceLevel < 0.0 || request.monthlyServiceLevel > 100.0) {
            throw new Error('A service level must be at least 0% and at most 100%.');
        }

        // Section 3: Annex 1 schedule
        let monthlyCredit: number;
        if (request.monthlyServiceLevel < data.availability2) {
            // Row 2
            monthlyCredit = (data.serviceCredit2 / 100.0) * request.monthlyCharge.doubleValue;
        } else if (request.monthlyServiceLevel < data.availability1) {
            // Row 1
            monthlyCredit = (data.serviceCredit1 / 100.0) * request.monthlyCharge.doubleValue;
        } else {
            monthlyCredit = 0.0;
        }

        // Clause 3.3: Monthly cap
        monthlyCredit = Math.min(monthlyCredit, (data.monthlyCapPercentage / 100.0) * request.monthlyCharge.doubleValue);

        // Clause 3.4: Yearly cap
        const yearlyCreditCap = (data.yearlyCapPercentage / 100.0) * (request.last11MonthCharge.doubleValue + request.monthlyCharge.doubleValue);
        monthlyCredit = Math.min(monthlyCredit, yearlyCreditCap - request.last11MonthCredit.doubleValue);

        // No credit owed
        if (monthlyCredit <= 0.0) {
            return {
                result: {
                    monthlyCredit: {
                        $class: 'org.accordproject.money@0.3.0.MonetaryAmount',
                        doubleValue: 0.0,
                        currencyCode: request.monthlyCharge.currencyCode,
                    },
                    $timestamp: now,
                    $class: `${NS}.InvoiceCredit`
                },
                events: []
            };
        }

        const event: IServiceCreditPaymentEvent = {
            $class: `${NS}.ServiceCreditPaymentEvent`,
            $timestamp: now,
            amount: {
                $class: 'org.accordproject.money@0.3.0.MonetaryAmount',
                doubleValue: monthlyCredit,
                currencyCode: request.monthlyCharge.currencyCode,
            },
            description: `payment owed by ${data.serviceProvider} to ${data.serviceConsumer} for delivery of service downtimes`
        };

        return {
            result: {
                monthlyCredit: {
                    $class: 'org.accordproject.money@0.3.0.MonetaryAmount',
                    doubleValue: toFixed(monthlyCredit),
                    currencyCode: request.monthlyCharge.currencyCode,
                },
                $timestamp: now,
                $class: `${NS}.InvoiceCredit`
            },
            events: [event]
        };
    }
}

export default ServiceLevelAgreementLogic;