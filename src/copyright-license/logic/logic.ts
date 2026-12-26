import { ITemplateModel, IPaymentRequest, IPayOut, IPaymentObligationEvent } from "./generated/org.accordproject.copyrightlicense@0.2.0";

type CopyrightLicenseResponse = {
    result: IPayOut;
    events: IPaymentObligationEvent[];
};

// @ts-ignore TemplateLogic is imported by the runtime
class CopyrightLicenseLogic extends TemplateLogic<ITemplateModel> {
    // @ts-ignore now is passed by the runtime
    async trigger(data: ITemplateModel, request: IPaymentRequest, _state: unknown, now: string): Promise<CopyrightLicenseResponse> {
        const event: IPaymentObligationEvent = {
            $class: 'org.accordproject.copyrightlicense@0.2.0.PaymentObligationEvent',
            $timestamp: now,
            amount: data.paymentClause.amount,
            description: `${data.licensee} should pay contract amount to ${data.licensor}`
        };

        return {
            result: {
                $class: 'org.accordproject.copyrightlicense@0.2.0.PayOut',
                $timestamp: now,
                amount: data.paymentClause.amount
            },
            events: [event]
        };
    }
}

export default CopyrightLicenseLogic;
