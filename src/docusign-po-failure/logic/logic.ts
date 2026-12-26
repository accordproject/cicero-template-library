import {
    ITemplateModel,
    IPurchaseOrderFailureResponse,
    IPurchaseOrderFailureState,
    IPurchaseOrderPaymentEvent
} from "./generated/org.accordproject.docusignpofailure@0.2.0";
import type { IDuration } from './generated/org.accordproject.time@0.3.0';
import { IMonetaryAmount, CurrencyCode } from './generated/org.accordproject.money@0.3.0';

function monetary(doubleValue: number, currencyCode: CurrencyCode): IMonetaryAmount {
    return {
        $class: 'org.accordproject.money@0.3.0.MonetaryAmount',
        doubleValue,
        currencyCode,
    };
}

type DurationUnit = IDuration['unit'];

const TemporalUnit = {
    seconds: 'seconds' as DurationUnit,
    minutes: 'minutes' as DurationUnit,
    hours: 'hours' as DurationUnit,
    days: 'days' as DurationUnit,
    weeks: 'weeks' as DurationUnit,
};

// Inline types from com.docusign.connect - generated files reference these types
interface ITabStatus {
    $class: string;
    tabType: string;
    status: string;
    tabLabel: string;
    tabName?: string;
}

interface ITextTabStatus extends ITabStatus {
    tabValue: string;
    customTabType?: string;
    originalValue?: string;
}

interface INumberTabStatus extends ITabStatus {
    tabValue: number;
    customTabType?: string;
    originalValue?: string;
}

interface IDateTabStatus extends ITabStatus {
    tabValue: string;
    customTabType?: string;
    originalValue?: string;
}

interface IRecipient {
    $class: string;
    status: string;
    email: string;
    userName: string;
    tabStatuses?: ITabStatus[];
}

interface IEnvelopeStatus {
    $class: string;
    status: string;
}

interface IDocuSignEnvelopeInformation {
    $class: string;
    envelopeStatus: IEnvelopeStatus;
    recipients?: IRecipient[];
}

interface PurchaseOrderResponse extends EngineResponse<IPurchaseOrderFailureState> {
    result: IPurchaseOrderFailureResponse;
    state: IPurchaseOrderFailureState;
    events: IPurchaseOrderPaymentEvent[];
}

// @ts-ignore TemplateLogic is imported by the runtime
class PurchaseOrderFailureLogic extends TemplateLogic<ITemplateModel, IPurchaseOrderFailureState> {

    // @ts-ignore InitResponse is imported by the runtime
    async init(data: ITemplateModel): Promise<InitResponse<IPurchaseOrderFailureState>> {
        return {
            state: {
                $class: 'org.accordproject.docusignpofailure@0.2.0.PurchaseOrderFailureState',
                $identifier: data.$identifier,
                pastFailures: [],
                nbPastFailures: 0
            }
        };
    }

    private convertDurationToMilliseconds(duration: IDuration): number {
        const MS_PER_SECOND = 1000;
        const MS_PER_MINUTE = MS_PER_SECOND * 60;
        const MS_PER_HOUR = MS_PER_MINUTE * 60;
        const MS_PER_DAY = MS_PER_HOUR * 24;
        const MS_PER_WEEK = MS_PER_DAY * 7;

        switch (duration.unit) {
            case TemporalUnit.seconds: return duration.amount * MS_PER_SECOND;
            case TemporalUnit.minutes: return duration.amount * MS_PER_MINUTE;
            case TemporalUnit.hours:   return duration.amount * MS_PER_HOUR;
            case TemporalUnit.days:    return duration.amount * MS_PER_DAY;
            case TemporalUnit.weeks:   return duration.amount * MS_PER_WEEK;
            default: throw new Error(`Unsupported temporal unit: ${duration.unit}`);
        }
    }

    private getAllTabStatuses(recipients: IRecipient[]): ITabStatus[] {
        const all: ITabStatus[] = [];
        for (const recipient of recipients) {
            if (recipient.tabStatuses) {
                all.push(...recipient.tabStatuses);
            }
        }
        return all;
    }

    private findTab(tabStatuses: ITabStatus[], name: string): ITabStatus | undefined {
        return tabStatuses.find(t => t.tabLabel === name || (t as any).tabName === name);
    }

    private getDateTabFromRecipients(env: IDocuSignEnvelopeInformation, name: string): Date | undefined {
        if (!env.recipients) return undefined;
        const tabs = this.getAllTabStatuses(env.recipients);
        const tab = this.findTab(tabs, name);
        if (!tab || tab.$class !== 'com.docusign.connect@0.4.0.DateTabStatus') return undefined;
        const dateTab = tab as IDateTabStatus;
        return new Date(dateTab.tabValue);
    }

    private getNumberTabFromRecipients(env: IDocuSignEnvelopeInformation, name: string): number | undefined {
        if (!env.recipients) return undefined;
        const tabs = this.getAllTabStatuses(env.recipients);
        const tab = this.findTab(tabs, name);
        if (!tab || tab.$class !== 'com.docusign.connect@0.4.0.NumberTabStatus') return undefined;
        return (tab as INumberTabStatus).tabValue;
    }

    private getTextTabFromRecipients(env: IDocuSignEnvelopeInformation, name: string): string | undefined {
        if (!env.recipients) return undefined;
        const tabs = this.getAllTabStatuses(env.recipients);
        const tab = this.findTab(tabs, name);
        if (!tab || tab.$class !== 'com.docusign.connect@0.4.0.TextTabStatus') return undefined;
        return (tab as ITextTabStatus).tabValue;
    }

    private failuresInRange(pastFailures: string[], rangeDuration: IDuration, now: string): string[] {
        const rangeMs = this.convertDurationToMilliseconds(rangeDuration);
        const cutoff = new Date(new Date(now).getTime() - rangeMs);
        return pastFailures.filter(d => new Date(d) > cutoff);
    }

    // @ts-ignore now is passed by the runtime
    async trigger(
        data: ITemplateModel,
        request: IDocuSignEnvelopeInformation,
        state: IPurchaseOrderFailureState,
        now: string
    ): Promise<PurchaseOrderResponse> {
        const deliveryDate = this.getDateTabFromRecipients(request, 'deliveryDate');
        if (!deliveryDate) {
            throw new Error('Could not find a deliveryDate tab');
        }

        const actualPrice = this.getNumberTabFromRecipients(request, 'actualPrice');
        if (actualPrice === undefined) {
            throw new Error('Could not find an actualPrice tab');
        }

        const currencyCodeStr = this.getTextTabFromRecipients(request, 'currencyCode');
        if (!currencyCodeStr) {
            throw new Error('Could not find a currencyCode tab');
        }
        const currencyCode = currencyCodeStr as CurrencyCode;

        const lateOneDuration = data.lateOne as unknown as IDuration;
        const lateTwoDuration = data.lateTwo as unknown as IDuration;
        const lateThreeDuration = data.lateThree as unknown as IDuration;
        const failureRangeDuration = data.failureRange as unknown as IDuration;

        const lateOneMs = this.convertDurationToMilliseconds(lateOneDuration);
        const lateTwoMs = this.convertDurationToMilliseconds(lateTwoDuration);
        const lateThreeMs = this.convertDurationToMilliseconds(lateThreeDuration);

        const currentTime = new Date(now).getTime();
        const deliveryMs = deliveryDate.getTime();

        // Check if delivery is late at all
        if (currentTime <= deliveryMs + lateOneMs) {
            return {
                result: {
                    $class: 'org.accordproject.docusignpofailure@0.2.0.PurchaseOrderFailureResponse',
                    $timestamp: now,
                    penaltyAmount: monetary(0.0, currencyCode)
                },
                state: { ...state },
                events: []
            };
        }

        // Determine penalty percentage based on lateness tier
        let penaltyPercent: number;
        if (currentTime > deliveryMs + lateThreeMs) {
            penaltyPercent = data.lateThreePercent;
        } else if (currentTime > deliveryMs + lateTwoMs) {
            penaltyPercent = data.lateTwoPercent;
        } else {
            penaltyPercent = data.lateOnePercent;
        }

        // Update past failures within range
        // DateTime values are ISO 8601 strings
        const updatedFailures = this.failuresInRange(
            [...state.pastFailures, deliveryDate.toISOString()],
            failureRangeDuration,
            now
        );
        const nbFailures = updatedFailures.length;

        // Calculate penalty amount
        let penaltyAmount = penaltyPercent / 100.0 * actualPrice;
        if (state.nbPastFailures >= data.maxFailures) {
            penaltyAmount += data.repeatedFailureCompensationAmount.doubleValue;
        }

        const newState: IPurchaseOrderFailureState = {
            $class: 'org.accordproject.docusignpofailure@0.2.0.PurchaseOrderFailureState',
            $identifier: state.$identifier,
            pastFailures: updatedFailures,
            nbPastFailures: nbFailures
        };

        const event: IPurchaseOrderPaymentEvent = {
            $class: 'org.accordproject.docusignpofailure@0.2.0.PurchaseOrderPaymentEvent',
            $timestamp: now,
            penaltyAmount: monetary(penaltyAmount, currencyCode),
            description: `${data.buyerName} should be paid a penalty`
        };

        return {
            result: {
                $class: 'org.accordproject.docusignpofailure@0.2.0.PurchaseOrderFailureResponse',
                $timestamp: now,
                penaltyAmount: monetary(penaltyAmount, currencyCode)
            },
            state: newState,
            events: [event]
        };
    }
}

export default PurchaseOrderFailureLogic;
